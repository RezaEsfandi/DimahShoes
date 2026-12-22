"""Atomic shared-cache guards for authentication; failures close auth safely."""
import hashlib
import ipaddress
import time

from django.conf import settings
from django.core.cache import cache
from rest_framework.exceptions import APIException, Throttled


class AuthenticationUnavailable(APIException):
    status_code = 503
    default_detail = 'Authentication is temporarily unavailable. Try again later.'
    default_code = 'authentication_unavailable'


def client_address(request):
    value = request.META.get('REMOTE_ADDR', '')
    if settings.AUTH_TRUST_PROXY_IP:
        # The private API gateway replaces this header with its trusted peer IP.
        value = request.META.get('HTTP_X_REAL_IP', value)
    try:
        return str(ipaddress.ip_address(value))
    except ValueError:
        return 'unknown'


def cache_key(scope, identity):
    return f'auth-security:{scope}:' + hashlib.sha256(str(identity).encode()).hexdigest()


def _window_id(window):
    return int(time.time()) // window


def rate_key(scope, identity, window):
    return cache_key(f'{scope}:{_window_id(window)}', identity)


def require_rate(scope, identity, limit, window):
    key = rate_key(scope, identity, window)
    try:
        if cache.add(key, 1, timeout=window * 2):
            count = 1
        else:
            try:
                count = cache.incr(key)
            except ValueError:
                # Expiry can race add/incr. Only the creator gets a first slot.
                count = 1 if cache.add(key, 1, timeout=window * 2) else cache.incr(key)
    except Exception:
        raise AuthenticationUnavailable() from None
    if count > limit:
        raise Throttled(wait=window)


def require_resend_cooldown(mobile):
    try:
        allowed = cache.add(cache_key('resend', mobile), 1, timeout=settings.AUTH_OTP_RESEND_SECONDS)
    except Exception:
        raise AuthenticationUnavailable() from None
    if not allowed:
        raise Throttled(wait=settings.AUTH_OTP_RESEND_SECONDS)


def admin_identity(request, email):
    return client_address(request) + '\x00' + email.casefold()


def require_admin_budget(identity):
    try:
        count = cache.get(rate_key('admin-failure', identity, settings.AUTH_ADMIN_FAILURE_WINDOW), 0)
    except Exception:
        raise AuthenticationUnavailable() from None
    if count >= settings.AUTH_ADMIN_FAILURE_LIMIT:
        raise Throttled(wait=settings.AUTH_ADMIN_FAILURE_WINDOW)


def clear_admin_failures(identity):
    try:
        cache.delete(rate_key('admin-failure', identity, settings.AUTH_ADMIN_FAILURE_WINDOW))
    except Exception:
        raise AuthenticationUnavailable() from None
