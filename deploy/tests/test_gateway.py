"""Live gateway contract tests; run only against an explicit disposable project.

GATEWAY_TEST_PROJECT=site-readiness GATEWAY_TEST_URL=http://127.0.0.1:18000
GATEWAY_TEST_HOST=api.example.test python -m unittest discover -s deploy/tests -v

No containers or volumes are started, stopped, or removed. A uniquely named media
directory and category are created and removed in the selected disposable stack.
"""

import base64
import json
import os
import subprocess
import unittest
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
import uuid


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@unittest.skipUnless(
    os.environ.get('GATEWAY_TEST_URL') and os.environ.get('GATEWAY_TEST_PROJECT'),
    'requires GATEWAY_TEST_URL and an explicit disposable GATEWAY_TEST_PROJECT',
)
class GatewayContractTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base_url = os.environ['GATEWAY_TEST_URL'].rstrip('/')
        parsed = urlsplit(cls.base_url)
        if parsed.scheme != 'http' or parsed.hostname not in {'127.0.0.1', 'localhost', '::1'}:
            raise ValueError('gateway tests require the private loopback HTTP endpoint')
        cls.host = os.environ.get('GATEWAY_TEST_HOST', 'api.example.test')
        project = os.environ['GATEWAY_TEST_PROJECT']
        selected = subprocess.run(
            ['docker', 'ps', '-q', '--filter', f'label=com.docker.compose.project={project}',
             '--filter', 'label=com.docker.compose.service=backend'],
            check=True, capture_output=True, text=True,
        ).stdout.split()
        if len(selected) != 1:
            raise ValueError('expected exactly one backend in the selected running project')
        cls.backend = selected[0]
        cls.fixture = '_gateway_test_' + uuid.uuid4().hex
        cls.pixel = base64.b64decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aA1cAAAAASUVORK5CYII='
        )
        source = (
            'from pathlib import Path; import base64; '
            f'p=Path("/app/media")/{cls.fixture!r}; p.mkdir(mode=0o755); '
            f'(p/"pixel.png").write_bytes(base64.b64decode({base64.b64encode(cls.pixel).decode()!r})); '
            '(p/"document.html").write_text("<script>alert(1)</script>"); '
            '(p/"image.svg").write_text("<svg/>"); '
            '(p/".hidden.png").write_bytes((p/"pixel.png").read_bytes()); '
            '(p/"linked.png").symlink_to(p/"pixel.png"); '
            'import os; os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings"); '
            'import django; django.setup(); from products.models import Category; '
            f'Category.objects.create(name={cls.fixture!r}, slug={cls.fixture!r}, '
            f'icon={cls.fixture + "/pixel.png"!r})'
        )
        subprocess.run(['docker', 'exec', cls.backend, 'python', '-c', source], check=True)

    @classmethod
    def tearDownClass(cls):
        source = (
            'from pathlib import Path; import shutil; '
            f'p=Path("/app/media")/{cls.fixture!r}; '
            'assert p.parent == Path("/app/media") and p.name.startswith("_gateway_test_"); '
            'import os; os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings"); '
            'import django; django.setup(); from products.models import Category; '
            f'Category.objects.filter(slug={cls.fixture!r}).delete(); '
            'shutil.rmtree(p)'
        )
        subprocess.run(['docker', 'exec', cls.backend, 'python', '-c', source], check=True)

    def request(self, path, headers=None):
        request_headers = {'Host': self.host, **(headers or {})}
        request = Request(self.base_url + path, headers=request_headers)
        try:
            return build_opener(NoRedirects).open(request, timeout=10)
        except HTTPError as response:
            return response

    def test_readiness_accepts_secure_forwarding_without_redirect_and_ignores_client_scheme(self):
        with self.request('/readyz', {'X-Forwarded-Proto': 'http',
                                     'Forwarded': 'proto=http;host=attacker.invalid',
                                     'X-Forwarded-Host': 'attacker.invalid'}) as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(json.load(response)['database'], 'ok')

    def test_absolute_image_url_uses_public_host_and_scheme_despite_spoofed_headers(self):
        for host in (self.host, self.host + ':8443'):
            with self.subTest(host=host), self.request(
                f'/api/v1/categories/{self.fixture}/',
                {'Host': host, 'X-Forwarded-Host': 'attacker.invalid',
                 'X-Forwarded-Proto': 'http', 'Forwarded': 'host=attacker.invalid;proto=http'},
            ) as response:
                self.assertEqual(response.status, 200)
                self.assertEqual(json.load(response)['icon'],
                                 f'https://{host}/media/{self.fixture}/pixel.png')

    def test_existing_image_is_readable_with_safe_headers(self):
        with self.request(f'/media/{self.fixture}/pixel.png') as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(response.read(), self.pixel)
            self.assertEqual(response.headers['Content-Type'], 'image/png')
            self.assertEqual(response.headers['X-Content-Type-Options'], 'nosniff')
            self.assertIn('sandbox', response.headers['Content-Security-Policy'])

    def test_existing_active_documents_hidden_files_and_symlinks_are_blocked(self):
        for name in ('document.html', 'image.svg', '.hidden.png', 'linked.png', ''):
            with self.subTest(name=name), self.request(f'/media/{self.fixture}/{name}') as response:
                self.assertIn(response.status, (403, 404))

    def test_oversized_upload_is_rejected_before_reading_body(self):
        with self.request('/api/v1/products/', {'Content-Length': str(21 * 1024 * 1024)}) as response:
            self.assertEqual(response.status, 413)


if __name__ == '__main__':
    unittest.main()
