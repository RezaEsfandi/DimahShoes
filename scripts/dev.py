"""Run the whole shop on this computer: python scripts/dev.py

First run creates the virtual environment, installs packages, builds a local
SQLite database and adds demo shoes. Ctrl+C stops everything it started.
"""
import os
import secrets
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND, STORE, ADMIN = ROOT / 'backend', ROOT / 'frontend', ROOT / 'admin-dashboard'
VENV = BACKEND / '.venv'
PYTHON = VENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
API = 'http://localhost:8300/api/v1'


def run(*command, cwd):
    subprocess.run([str(part) for part in command], cwd=cwd, check=True)


def stale(marker: Path, source: Path) -> bool:
    return not marker.exists() or marker.stat().st_mtime < source.stat().st_mtime


def prepare(npm: str) -> None:
    if not PYTHON.exists():
        run(sys.executable, '-m', 'venv', VENV, cwd=BACKEND)
    installed = VENV / '.requirements-installed'
    if stale(installed, BACKEND / 'requirements.txt'):
        run(PYTHON, '-m', 'ensurepip', '--upgrade', cwd=BACKEND)  # uv environments come without pip
        run(PYTHON, '-m', 'pip', 'install', '-q', '-r', 'requirements.txt', cwd=BACKEND)
        installed.touch()
    env_file = BACKEND / '.env'
    if not env_file.exists():
        env_file.write_text(
            f'SECRET_KEY={secrets.token_urlsafe(64)}\nDEBUG=True\nDB_ENGINE=sqlite\n'
            'SMS_PROVIDER=console\nPAYMENT_PROVIDER=demo\n', encoding='utf-8')
        env_file.chmod(0o600)
    for app in (STORE, ADMIN):
        if stale(app / 'node_modules/.package-lock.json', app / 'package-lock.json'):
            run(npm, 'ci', cwd=app)
    run(PYTHON, 'manage.py', 'migrate', '--verbosity', '0', cwd=BACKEND)
    run(PYTHON, 'manage.py', 'seed_demo', '--create-admin', cwd=BACKEND)


def main() -> int:
    if sys.version_info < (3, 11):
        print('Python 3.11 or newer is required.')
        return 1
    npm = shutil.which('npm')
    if not npm:
        print('Node.js 24 or newer is required: https://nodejs.org')
        return 1
    prepare(npm)
    services = [
        ([PYTHON, 'manage.py', 'runserver', '127.0.0.1:8300'], BACKEND, {}),
        ([npm, 'run', 'dev'], STORE, {'NEXT_PUBLIC_API_URL': API, 'NEXT_PUBLIC_SITE_URL': 'http://localhost:3300'}),
        ([npm, 'run', 'dev'], ADMIN, {'VITE_API_URL': API, 'VITE_STOREFRONT_URL': 'http://localhost:3300'}),
    ]
    group = {'creationflags': subprocess.CREATE_NEW_PROCESS_GROUP} if os.name == 'nt' else {'start_new_session': True}
    running: list[subprocess.Popen] = []

    def interrupt(*_):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupt)
    try:
        for command, cwd, extra in services:
            running.append(subprocess.Popen([str(part) for part in command], cwd=cwd, env={**os.environ, **extra}, **group))
        print('\n  Shop    http://localhost:3300\n  Admin   http://localhost:3302\n'
              '  Admin sign-in is in .local/demo-access.json. Ctrl+C stops everything.\n', flush=True)
        while all(process.poll() is None for process in running):
            time.sleep(0.5)
        print('One of the services stopped, so the others are being stopped too.')
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in running:
            if process.poll() is not None:
                continue
            if os.name == 'nt':
                subprocess.run(['taskkill', '/T', '/F', '/PID', str(process.pid)], capture_output=True, check=False)
            else:
                os.killpg(process.pid, signal.SIGTERM)
        for process in running:
            process.wait()


if __name__ == '__main__':
    raise SystemExit(main())
