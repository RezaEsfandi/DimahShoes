"""Verify production proxy routes over real, CA-verified local TLS.

Run after a disposable production stack is healthy:
    python deploy/tests/verify_tls_edge.py --project site-verify-ci

Creates only its own labelled temporary Caddy container and a unique category /
image fixture. Production Caddyfile is unchanged except local_certs in a private
temporary copy. No public ACME requests, global CA installation, or DNS edits.
"""

import argparse
import base64
from contextlib import contextmanager
import http.client
import json
from pathlib import Path
import re
import socket
import ssl
import subprocess
import tempfile
import time
import uuid


LABEL = 'io.donyaye-koochooloo.tls-verification'
PIXEL = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aA1cAAAAASUVORK5CYII='
)
DOMAINS = {'STORE_DOMAIN': 'store.example.test', 'API_DOMAIN': 'api.example.test',
           'ADMIN_DOMAIN': 'admin.example.test', 'ACME_EMAIL': 'verification@example.test'}


def validate_project(project):
    if project != 'site-readiness' and not re.fullmatch(r'site-verify-[a-z0-9][a-z0-9-]*', project):
        raise ValueError('select site-readiness or an explicit site-verify-* disposable project')


def local_certs_config(source):
    if not source.startswith('{\n'):
        raise ValueError('production Caddyfile must start with its global options block')
    return source.replace('{\n', '{\n\tlocal_certs\n', 1)


def docker(*arguments, check=True):
    return subprocess.run(['docker', *arguments], check=check, capture_output=True,
                          text=True, timeout=120)


def selected_stack(project):
    validate_project(project)
    containers = {}
    for service in ('backend', 'frontend', 'admin', 'api-gateway'):
        matches = docker('ps', '-q', '--filter', f'label=com.docker.compose.project={project}',
                         '--filter', f'label=com.docker.compose.service={service}').stdout.split()
        if len(matches) != 1:
            raise ValueError(f'expected one running {service} in selected project {project}')
        containers[service] = json.loads(docker('inspect', matches[0]).stdout)[0]
    networks = set(containers['backend']['NetworkSettings']['Networks'])
    for container in containers.values():
        networks.intersection_update(container['NetworkSettings']['Networks'])
    owned = []
    for network in networks:
        details = json.loads(docker('network', 'inspect', network).stdout)[0]
        if (details.get('Labels') or {}).get('com.docker.compose.project') == project:
            owned.append(network)
    if len(owned) != 1:
        raise ValueError('expected one shared private network owned by selected project')
    return containers['backend']['Id'], owned[0]


class LoopbackHTTPSConnection(http.client.HTTPSConnection):
    """Use public SNI / hostname validation while connecting only to loopback."""

    def __init__(self, hostname, local_port, context):
        super().__init__(hostname, context=context, timeout=15)
        self.local_port = local_port
        self.verified_context = context

    def connect(self):
        peer = socket.create_connection(('127.0.0.1', self.local_port), self.timeout)
        try:
            self.sock = self.verified_context.wrap_socket(peer, server_hostname=self.host)
        except BaseException:
            peer.close()
            raise


def request(hostname, port, path, context=None, headers=None):
    connection = (LoopbackHTTPSConnection(hostname, port, context) if context else
                  http.client.HTTPConnection('127.0.0.1', port, timeout=15))
    try:
        connection.request('GET', path, headers={'Host': hostname, **(headers or {})})
        response = connection.getresponse()
        return response.status, dict(response.getheaders()), response.read()
    finally:
        connection.close()


def require(condition, message):
    if not condition:
        raise AssertionError(message)


@contextmanager
def image_fixture(backend):
    name = '_tls_test_' + uuid.uuid4().hex
    setup = (
        'import os; os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings"); '
        'import django; django.setup(); from products.models import Category; '
        'from pathlib import Path; import base64; '
        f'p=Path("/app/media")/{name!r}; p.mkdir(mode=0o755); '
        f'(p/"pixel.png").write_bytes(base64.b64decode({base64.b64encode(PIXEL).decode()!r})); '
        f'Category.objects.create(name={name!r}, slug={name!r}, icon={name + "/pixel.png"!r})'
    )
    cleanup = (
        'import os; os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings"); '
        'import django; django.setup(); from products.models import Category; '
        'from pathlib import Path; import shutil; '
        f'p=Path("/app/media")/{name!r}; '
        'assert p.parent == Path("/app/media") and p.name.startswith("_tls_test_"); '
        f'Category.objects.filter(slug={name!r}).delete(); '
        'shutil.rmtree(p, ignore_errors=True)'
    )
    try:
        docker('exec', backend, 'python', '-c', setup)
        yield name
    finally:
        docker('exec', backend, 'python', '-c', cleanup)


def verify_routes(backend, https_port, http_port, context):
    for hostname, path in (('store.example.test', '/'), ('admin.example.test', '/healthz'),
                           ('api.example.test', '/readyz')):
        status, _, body = request(hostname, https_port, path, context)
        require(status == 200, f'HTTPS {hostname}{path}: expected 200, received {status}')
        if hostname == 'api.example.test':
            require(json.loads(body).get('database') == 'ok', 'HTTPS API database readiness failed')
        print(f'PASS verified TLS route: {hostname}{path}')

        status, headers, _ = request(hostname, http_port, path)
        require(status in (301, 308), f'HTTP {hostname}: missing HTTPS redirect')
        require(headers.get('Location') == f'https://{hostname}{path}',
                f'HTTP {hostname}: redirect does not preserve public host and path')
    print('PASS automatic HTTP to HTTPS redirects on all three hosts')

    with image_fixture(backend) as fixture:
        for host in ('api.example.test', f'api.example.test:{https_port}'):
            status, _, body = request(
                'api.example.test', https_port, f'/api/v1/categories/{fixture}/', context,
                {'Host': host, 'X-Forwarded-Host': 'attacker.invalid',
                 'X-Forwarded-Proto': 'http', 'X-Forwarded-For': '203.0.113.99',
                 'Forwarded': 'host=attacker.invalid;proto=http', 'X-Forwarded-Port': '80'},
            )
            require(status == 200, f'forwarding sanitation request failed with {status}')
            image_url = json.loads(body)['icon']
            require(image_url == f'https://{host}/media/{fixture}/pixel.png',
                    'absolute image URL leaked an untrusted host/scheme or lost the public port')
        status, headers, body = request('api.example.test', https_port,
                                        f'/media/{fixture}/pixel.png', context)
        require(status == 200 and body == PIXEL, 'HTTPS media bytes differ or are unavailable')
        require(headers.get('Content-Type') == 'image/png', 'HTTPS media MIME type is unsafe')
        require(headers.get('X-Content-Type-Options') == 'nosniff', 'HTTPS media lacks nosniff')
    print('PASS forwarding header sanitation, public image URLs / ports and HTTPS media')


def verify(project, https_port, http_port):
    backend, network = selected_stack(project)
    token = uuid.uuid4().hex
    container_id = None
    with tempfile.TemporaryDirectory(prefix='site-tls-verification-') as directory:
        temporary = Path(directory)
        source = Path(__file__).parents[1].joinpath('Caddyfile').read_text(encoding='utf-8')
        config = temporary / 'Caddyfile'
        config.write_text(local_certs_config(source), encoding='utf-8', newline='\n')
        cidfile = temporary / 'container.id'
        try:
            arguments = ['create', '--name', 'site-tls-check-' + token,
                         '--cidfile', str(cidfile), '--label', f'{LABEL}={token}',
                         '--network', network, '--publish', f'127.0.0.1:{https_port}:443',
                         '--publish', f'127.0.0.1:{http_port}:80',
                         '--tmpfs', '/data:rw,mode=0700', '--tmpfs', '/config:rw,mode=0700',
                         '--mount', f'type=bind,source={config.resolve().as_posix()},target=/etc/caddy/Caddyfile,readonly']
            for key, value in DOMAINS.items():
                arguments.extend(['--env', f'{key}={value}'])
            arguments.append('caddy:2-alpine')
            container_id = docker(*arguments).stdout.strip()
            require(re.fullmatch(r'[a-f0-9]{64}', container_id), 'Docker did not return a full container ID')
            docker('start', container_id)
            certificate = temporary / 'local-root.crt'
            deadline = time.monotonic() + 60
            while True:
                # Docker's archive/cp endpoint does not reliably traverse tmpfs
                # mounts. Read this public certificate in the running namespace.
                result = docker('exec', container_id, 'cat',
                                '/data/caddy/pki/authorities/local/root.crt', check=False)
                if result.returncode == 0:
                    certificate.write_text(result.stdout, encoding='ascii')
                    break
                if time.monotonic() >= deadline:
                    raise RuntimeError('temporary Caddy did not create its local CA within 60 seconds')
                time.sleep(0.5)
            # Trust exactly the exported temporary CA. Certificate chain and
            # public hostname checks remain enabled; no system trust is loaded.
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            context.load_verify_locations(cafile=str(certificate))
            require(context.verify_mode == ssl.CERT_REQUIRED and context.check_hostname,
                    'TLS certificate validation must remain enabled')
            while True:
                try:
                    status, _, _ = request('api.example.test', https_port, '/readyz', context)
                    if status == 200:
                        break
                except (OSError, http.client.HTTPException):
                    pass
                if time.monotonic() >= deadline:
                    raise RuntimeError('temporary Caddy HTTPS route did not become ready within 60 seconds')
                time.sleep(0.5)
            try:
                try:
                    request('api.example.test', https_port, '/readyz',
                            ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT))
                except ssl.SSLCertVerificationError:
                    print('PASS untrusted local CA is rejected; exported CA is required')
                else:
                    raise AssertionError('TLS unexpectedly accepted a certificate without the test CA')
                verify_routes(backend, https_port, http_port, context)
            except BaseException:
                print(docker('logs', '--tail', '30', container_id, check=False).stderr)
                raise
        except BaseException:
            if container_id:
                logs = docker('logs', '--tail', '40', container_id, check=False)
                print(logs.stdout + logs.stderr, flush=True)
            raise
        finally:
            if container_id is None and cidfile.exists():
                container_id = cidfile.read_text(encoding='utf-8').strip()
            if container_id:
                require(re.fullmatch(r'[a-f0-9]{64}', container_id), 'refusing cleanup with invalid container ID')
                details = json.loads(docker('inspect', container_id).stdout)[0]
                require((details['Config'].get('Labels') or {}).get(LABEL) == token,
                        'refusing cleanup: temporary container ownership label differs')
                docker('rm', '--force', container_id)
    print('PASS temporary TLS container and unique verification fixtures cleaned')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project', required=True)
    parser.add_argument('--https-port', type=int, default=18443)
    parser.add_argument('--http-port', type=int, default=18080)
    arguments = parser.parse_args()
    for port in (arguments.https_port, arguments.http_port):
        if not 1024 <= port <= 65535:
            parser.error('verification ports must be between 1024 and 65535')
    if arguments.https_port == arguments.http_port:
        parser.error('verification HTTP and HTTPS ports must differ')
    verify(arguments.project, arguments.https_port, arguments.http_port)


if __name__ == '__main__':
    main()
