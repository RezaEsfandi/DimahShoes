#!/usr/bin/env python3
"""Private production operations. Python stdlib only; Docker Compose v2 required."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import subprocess
import sys
import tarfile
from datetime import datetime, timezone
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ENV = ROOT / '.local' / 'production.env'


def read_env(path):
    result = {}
    for number, line in enumerate(Path(path).read_text(encoding='utf-8-sig').splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        key, sep, value = line.partition('=')
        if not sep or not re.fullmatch(r'[A-Z][A-Z0-9_]*', key):
            raise ValueError(f'Invalid environment assignment on line {number}')
        if key in result:
            raise ValueError(f'Duplicate environment key: {key}')
        if '$' in value or '\x00' in value:
            raise ValueError(f'Unsupported interpolation in {key}; use literal values')
        result[key] = value.strip().strip('"\'')
    return result


def generate_env(path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    template = (ROOT / '.env.production.example').read_text(encoding='utf-8')
    values = {'SECRET_KEY': secrets.token_urlsafe(64), 'DB_PASSWORD': secrets.token_urlsafe(40),
              'BOOTSTRAP_ADMIN_PASSWORD': secrets.token_urlsafe(32)}
    lines, seen = [], set()
    for line in template.splitlines():
        key = line.partition('=')[0]
        if key in values:
            line = f'{key}={values[key]}'
            seen.add(key)
        lines.append(line)
    for key, value in values.items():
        if key not in seen:
            lines.append(f'{key}={value}')
    if not any(x.startswith('BOOTSTRAP_ADMIN_EMAIL=') for x in lines):
        lines.extend(['BOOTSTRAP_ADMIN_EMAIL=', 'BOOTSTRAP_ADMIN_MOBILE='])
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, 'w', encoding='utf-8', newline='\n') as stream:
        stream.write('\n'.join(lines) + '\n')
    os.chmod(path, 0o600)


def validate_env(values, tls=False, require_providers=False):
    errors, warnings = [], []
    def flag(key, expected):
        if values.get(key, str(expected)).lower() != str(expected).lower():
            errors.append(f'{key} must be {expected}')
    flag('DEBUG', False)
    for key in ('SECURE_SSL_REDIRECT', 'SESSION_COOKIE_SECURE', 'CSRF_COOKIE_SECURE', 'USE_X_FORWARDED_PROTO', 'USE_X_FORWARDED_HOST'):
        if values.get(key, '').lower() != 'true':
            errors.append(f'{key} must be True')
    for key, length in (('SECRET_KEY', 50), ('DB_PASSWORD', 24)):
        value = values.get(key, '')
        if len(value) < length or any(x in value.lower() for x in ('replace-', 'changeme', 'django-insecure')):
            errors.append(f'{key} requires a generated private secret')
    hosts = [x.strip() for x in values.get('ALLOWED_HOSTS', '').split(',') if x.strip()]
    def hostname(value):
        return len(value) <= 253 and all(re.fullmatch(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?', label)
                                         for label in value.split('.'))
    if not hosts or not all(hostname(x) for x in hosts):
        errors.append('ALLOWED_HOSTS requires explicit hostnames')
    try:
        if int(values.get('SECURE_HSTS_SECONDS', '0')) <= 0:
            raise ValueError
    except ValueError:
        errors.append('SECURE_HSTS_SECONDS must be a positive integer')
    ports = []
    for key, default in (('BACKEND_HOST_PORT', '8000'), ('FRONTEND_HOST_PORT', '3000'), ('ADMIN_HOST_PORT', '3002')):
        try:
            number = int(values.get(key, default))
            if not 1 <= number <= 65535:
                raise ValueError
            ports.append(number)
        except ValueError:
            errors.append(f'{key} requires a valid TCP port')
    if len(ports) != len(set(ports)):
        errors.append('Application host ports must be different')
    urls = {}
    for key in ('NEXT_PUBLIC_API_URL', 'VITE_API_URL', 'NEXT_PUBLIC_SITE_URL'):
        value = values.get(key, '')
        parsed = urlsplit(value)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
            errors.append(f'{key} requires an HTTPS URL without credentials/query/fragment')
        urls[key] = parsed
    if urls['NEXT_PUBLIC_API_URL'].hostname not in hosts:
        errors.append('ALLOWED_HOSTS must include the public API hostname')
    if values.get('VITE_API_URL') != values.get('NEXT_PUBLIC_API_URL'):
        errors.append('VITE_API_URL and NEXT_PUBLIC_API_URL must match')
    if urls['NEXT_PUBLIC_SITE_URL'].path not in ('', '/'):
        errors.append('NEXT_PUBLIC_SITE_URL must be an origin without a path')
    for key in ('NEXT_PUBLIC_API_URL', 'VITE_API_URL'):
        if urls[key].path.rstrip('/') != '/api/v1':
            errors.append(f'{key} must end in /api/v1')
    for key in ('CORS_ALLOWED_ORIGINS', 'CSRF_TRUSTED_ORIGINS'):
        origins = values.get(key, '').split(',')
        if not all(urlsplit(x).scheme == 'https' and urlsplit(x).hostname and not urlsplit(x).username
                   and not urlsplit(x).password and urlsplit(x).path in ('', '/') and not urlsplit(x).query
                   and not urlsplit(x).fragment for x in origins):
            errors.append(f'{key} requires explicit HTTPS origins')
        site = values.get('NEXT_PUBLIC_SITE_URL', '').rstrip('/')
        if site not in [x.rstrip('/') for x in origins]:
            errors.append(f'{key} must include the storefront origin')
    sms = values.get('SMS_PROVIDER', 'kavenegar')
    credentials = {'kavenegar': ('KAVENEGAR_API_KEY',), 'ghasedak': ('GHASEDAK_API_KEY', 'GHASEDAK_TEMPLATE'),
                   'custom': ('SMS_API_URL', 'SMS_API_KEY')}
    if sms not in credentials:
        errors.append('SMS_PROVIDER must select kavenegar, ghasedak or custom')
    elif not all(values.get(key) for key in credentials[sms]):
        (errors if require_providers else warnings).append('SMS integration pending: customer OTP delivery is unavailable until it is set here or in the panel')
    if sms == 'custom' and values.get('SMS_API_URL') and urlsplit(values['SMS_API_URL']).scheme != 'https':
        errors.append('SMS_API_URL must use HTTPS')
    if values.get('PAYMENT_PROVIDER', 'zarinpal') != 'zarinpal':
        errors.append('PAYMENT_PROVIDER must be zarinpal')
    if not values.get('ZARINPAL_MERCHANT_ID'):
        (errors if require_providers else warnings).append('Payment integration pending: checkout payments are unavailable until it is set here or in the panel')
    flag('ZARINPAL_SANDBOX', False)
    if tls:
        if len({values.get(key) for key in ('STORE_DOMAIN', 'API_DOMAIN', 'ADMIN_DOMAIN')}) != 3:
            errors.append('STORE_DOMAIN, API_DOMAIN and ADMIN_DOMAIN must be distinct')
        for key, parsed in urls.items():
            try:
                if parsed.port not in (None, 443):
                    errors.append(f'{key} must use the TLS edge default HTTPS port')
            except ValueError:
                errors.append(f'{key} requires a valid port')
        admin_origin = 'https://' + values.get('ADMIN_DOMAIN', '')
        for key in ('CORS_ALLOWED_ORIGINS', 'CSRF_TRUSTED_ORIGINS'):
            if admin_origin not in [origin.strip().rstrip('/') for origin in values.get(key, '').split(',')]:
                errors.append(f'{key} must include the administrator origin')
        for key in ('STORE_DOMAIN', 'API_DOMAIN', 'ADMIN_DOMAIN'):
            domain = values.get(key, '')
            if not re.fullmatch(r'[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?', domain) or '.' not in domain or domain.endswith(('.test', '.example', '.localhost')) or 'example.com' in domain:
                errors.append(f'{key} requires a purchased public DNS hostname')
        if '@' not in values.get('ACME_EMAIL', ''):
            errors.append('ACME_EMAIL requires a certificate contact email')
        for domain_key, url_key in (('STORE_DOMAIN', 'NEXT_PUBLIC_SITE_URL'), ('API_DOMAIN', 'NEXT_PUBLIC_API_URL')):
            if values.get(domain_key) != urls[url_key].hostname:
                errors.append(f'{domain_key} must match {url_key}')
    return errors, warnings


def compose_base(env_file, project, tls=False):
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]*', project):
        raise ValueError('Project must be an explicit lowercase Docker Compose project name')
    result = ['docker', 'compose', '--env-file', str(Path(env_file).resolve()), '-p', project,
              '-f', str(ROOT / 'docker-compose.prod.yml')]
    return result + (['--profile', 'tls'] if tls else [])


def run(command, **kwargs):
    # Never echo commands: stdin and environment may contain private credentials.
    if command[:2] == ['docker', 'compose'] and '--env-file' in command:
        selected = read_env(command[command.index('--env-file') + 1])
        template_keys = read_env(ROOT / '.env.production.example')
        managed = set(selected) | set(template_keys)
        inherited = kwargs.pop('env', os.environ)
        effective = {key: value for key, value in inherited.items()
                     if key not in managed and not key.startswith('COMPOSE_')}
        effective.update(selected)
        kwargs['env'] = effective
    return subprocess.run(command, cwd=ROOT, check=True, **kwargs)


def write_manifest(folder, project):
    folder = Path(folder)
    manifest = {'version': 1, 'project': project, 'created_utc': datetime.now(timezone.utc).isoformat(),
                'sha256': {name: file_hash(folder / name)
                           for name in ('database.dump', 'media.tar.gz')}}
    (folder / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')


def file_hash(path):
    digest = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def verify_backup(folder, project, confirmation):
    folder = Path(folder).resolve(strict=True)
    if confirmation != project:
        raise ValueError('Restore requires --confirm-project matching the selected project')
    manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))
    if manifest.get('version') != 1 or manifest.get('project') != project:
        raise ValueError('Backup belongs to a different project or unsupported format')
    for name in ('database.dump', 'media.tar.gz'):
        path = folder / name
        if path.is_symlink() or not path.is_file():
            raise ValueError('Backup requires ordinary files inside its selected directory')
        actual = file_hash(path)
        if actual != manifest.get('sha256', {}).get(name):
            raise ValueError(f'Backup checksum mismatch: {name}')
    with (folder / 'database.dump').open('rb') as stream:
        if stream.read(5) != b'PGDMP':
            raise ValueError('Database backup must be PostgreSQL custom format')
    with tarfile.open(folder / 'media.tar.gz', 'r:gz') as archive:
        for item in archive:
            path = PurePosixPath(item.name)
            if path.is_absolute() or '..' in path.parts or '\\' in item.name or ':' in item.name or not (item.isfile() or item.isdir()):
                raise ValueError('Unsafe media archive member')
    return folder


def backup(base, folder, project):
    folder = Path(folder).resolve()
    folder.mkdir(parents=True, exist_ok=False, mode=0o700)
    writers_stopped = False
    try:
        run(base + ['stop', 'frontend', 'admin', 'api-gateway', 'backend', 'worker', 'beat'])
        writers_stopped = True
        for filename, command in (
            ('database.dump', ['exec', '-T', 'db', 'sh', '-c', 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom']),
            ('media.tar.gz', ['run', '--rm', '-T', '--no-deps', 'backend', 'tar', '-czf', '-', '-C', '/app/media', '.'])):
            descriptor = os.open(folder / filename, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, 'wb') as stream:
                run(base + command, stdout=stream)
        write_manifest(folder, project)
        os.chmod(folder / 'manifest.json', 0o600)
        verify_backup(folder, project, project)
    except Exception:
        # Keep partial files for diagnosis, never label them as a valid backup.
        (folder / 'manifest.json').unlink(missing_ok=True)
        raise
    finally:
        if writers_stopped:
            run(base + ['up', '-d', '--wait', '--wait-timeout', '300'])


def restore(base, folder, project, confirmation):
    folder = verify_backup(folder, project, confirmation)
    # Stop every writer. A failed restore deliberately leaves writers stopped.
    run(base + ['stop', 'frontend', 'admin', 'api-gateway', 'backend', 'worker', 'beat'])
    run(base + ['up', '-d', '--wait', 'db', 'redis'])
    with (folder / 'database.dump').open('rb') as stream:
        run(base + ['exec', '-T', 'db', 'sh', '-c', 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --exit-on-error --single-transaction'], stdin=stream)
    # Only the selected Compose project's mounted media volume is modified.
    with (folder / 'media.tar.gz').open('rb') as stream:
        run(base + ['run', '--rm', '-T', '--no-deps', 'backend', 'sh', '-c',
                    'find /app/media -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && tar -xzf - -C /app/media --no-same-owner --no-same-permissions'], stdin=stream)
    run(base + ['run', '--rm', '-T', 'backend', 'python', 'manage.py', 'migrate', '--noinput'])
    run(base + ['up', '-d', '--wait', '--wait-timeout', '300'])


def require_verification_project(project):
    if project != 'site-readiness' and not re.fullmatch(r'site-verify-[a-z0-9][a-z0-9_-]*', project):
        raise ValueError('Fixtures/cleanup require site-readiness or site-verify-* disposable project')


def bootstrap(base, values):
    keys = ('BOOTSTRAP_ADMIN_EMAIL', 'BOOTSTRAP_ADMIN_MOBILE', 'BOOTSTRAP_ADMIN_PASSWORD')
    if not all(values.get(key) for key in keys):
        raise ValueError('Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_MOBILE and generated BOOTSTRAP_ADMIN_PASSWORD in the private env file')
    # Forward via stdin, never process arguments or docker compose config output.
    code = "import json,os,sys; os.environ.update(json.load(sys.stdin)); from django.core.management import call_command; call_command('bootstrap_production')"
    run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'shell', '-c', code],
        input=json.dumps({key: values[key] for key in keys}).encode())


def preflight(values, tls=False, require_providers=False):
    errors, warnings = validate_env(values, tls=tls, require_providers=require_providers)
    for message in warnings:
        print(f'[PENDING] {message}')
    if errors:
        raise ValueError('\n'.join(errors))
    print('[OK] Production configuration validated; secret values withheld')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file', type=Path, default=DEFAULT_ENV)
    parser.add_argument('--project', default='shop-prod')
    parser.add_argument('--tls', action='store_true')
    sub = parser.add_subparsers(dest='action', required=True)
    sub.add_parser('generate-env')
    validate = sub.add_parser('validate')
    validate.add_argument('--require-providers', action='store_true')
    sub.add_parser('deploy')
    sub.add_parser('bootstrap')
    sub.add_parser('status')
    sub.add_parser('smoke')
    save = sub.add_parser('backup')
    save.add_argument('--output', type=Path, required=True)
    load = sub.add_parser('restore')
    load.add_argument('--backup', type=Path, required=True)
    load.add_argument('--confirm-project', required=True)
    verify = sub.add_parser('verify-stack')
    verify.add_argument('--cleanup', action='store_true', help='Remove only this disposable project after successful verification')
    args = parser.parse_args()
    if args.action == 'generate-env':
        generate_env(args.env_file)
        print('Generated private environment file; edit identity/domain/provider values before deployment.')
        return
    values = read_env(args.env_file)
    preflight(values, args.tls, getattr(args, 'require_providers', False))
    base = compose_base(args.env_file, args.project, args.tls)
    if args.action == 'validate':
        return
    if args.action == 'status':
        run(base + ['ps'])
    elif args.action == 'backup':
        backup(base, args.output, args.project)
        print('[OK] Database/media backup and checksums completed; keep this directory private and off-server')
    elif args.action == 'restore':
        restore(base, args.backup, args.project, args.confirm_project)
        run_smoke(values)
    elif args.action == 'bootstrap':
        bootstrap(base, values)
    elif args.action == 'deploy':
        run(base + ['config', '--quiet'])
        run(base + ['build', '--pull'])
        run(base + ['up', '-d', '--wait', 'db', 'redis'])
        run(base + ['run', '--rm', '-T', 'backend', 'python', 'manage.py', 'migrate', '--noinput'])
        run(base + ['run', '--rm', '-T', 'backend', 'python', 'manage.py', 'check', '--deploy', '--fail-level', 'ERROR'])
        run(base + ['up', '-d', '--wait', '--wait-timeout', '300'])
        bootstrap(base, values)
        run_smoke(values)
    elif args.action == 'smoke':
        run_smoke(values)
    elif args.action == 'verify-stack':
        require_verification_project(args.project)
        from verify_production import verify_stack
        verify_stack(base, values, args.project)
        if args.cleanup:
            run(base + ['down', '--volumes', '--remove-orphans'])


def run_smoke(values):
    run([sys.executable, str(ROOT / 'scripts' / 'smoke-prod.py'),
         '--backend', 'http://127.0.0.1:' + values.get('BACKEND_HOST_PORT', '8000'),
         '--frontend', 'http://127.0.0.1:' + values.get('FRONTEND_HOST_PORT', '3000'),
         '--admin', 'http://127.0.0.1:' + values.get('ADMIN_HOST_PORT', '3002')])


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, tarfile.TarError) as exc:
        # Do not print command/env/input or subprocess output containing credentials.
        if isinstance(exc, subprocess.CalledProcessError):
            print(f'Operation failed (exit {exc.returncode}); inspect private service logs.', file=sys.stderr)
        else:
            print(f'Operation failed: {exc}', file=sys.stderr)
        raise SystemExit(1)
