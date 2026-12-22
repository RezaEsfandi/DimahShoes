"""Authentication storage checks for explicitly disposable PostgreSQL stacks."""
import subprocess

from production import require_verification_project, run


AUTH_VERIFICATION = r'''
import subprocess, sys, threading, uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from django.core.cache import cache
from django.db import connection, connections
from django.utils import timezone
from accounts.models import OTPVerification
import accounts.auth_limits as limits

assert connection.vendor == 'postgresql', 'Runtime authentication verification requires PostgreSQL'
otp = OTPVerification.objects.create(mobile='09129998877', code=OTPVerification.generate_code(),
                                     expires_at=timezone.now()+timedelta(minutes=2))
scope = 'verification-only-' + uuid.uuid4().hex
identity = uuid.uuid4().hex
limits._window_id = lambda window: 0
key = limits.rate_key(scope, identity, 60)
try:
    barrier = threading.Barrier(4)
    def claim_once(_):
        try:
            candidate = OTPVerification.objects.get(pk=otp.pk)
            barrier.wait(timeout=10)
            return candidate.claim(candidate.code)
        finally:
            connections.close_all()
    with ThreadPoolExecutor(max_workers=4) as workers:
        claimed = list(workers.map(claim_once, range(4)))
    assert sum(claimed) == 1, 'One issued code must have exactly one successful concurrent claim'
    limits.require_rate(scope, identity, 1, 60)
    child_code = "import accounts.auth_limits as limits; from rest_framework.exceptions import Throttled; limits._window_id=lambda window:0; "
    child_code += "\ntry:\n    limits.require_rate("+repr(scope)+","+repr(identity)+",1,60)\nexcept Throttled:\n    pass\nelse:\n    raise AssertionError('Another process bypassed the shared authentication budget')"
    result = subprocess.run([sys.executable, 'manage.py', 'shell', '-c', child_code],
                            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=30)
    assert result.returncode == 0, 'Shared authentication budget must span independent application processes'
finally:
    OTPVerification.objects.filter(pk=otp.pk).delete()
    cache.delete(key)
'''


def verify_database_auth(base, project):
    require_verification_project(project)
    run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'shell', '-c', AUTH_VERIFICATION],
        stdout=subprocess.DEVNULL)
    print('[OK] PostgreSQL concurrent OTP claims and cross-process Redis authentication limits verified')
