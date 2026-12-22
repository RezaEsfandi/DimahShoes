import io
import os
import json
import tarfile
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

import production as prod


class ProductionOperationsTests(unittest.TestCase):
    def test_embedded_production_verification_programs_are_executable_python(self):
        from verify_runtime_auth import AUTH_VERIFICATION
        from verify_production import FIXTURE
        from verify_recovery import RECOVERY_FIXTURE
        compile(AUTH_VERIFICATION, '<runtime-auth-verification>', 'exec')
        compile(FIXTURE, '<production-fixture>', 'exec')
        compile(RECOVERY_FIXTURE, '<recovery-fixture>', 'exec')

    def tls_values(self):
        values = self.valid()
        values.update(STORE_DOMAIN='shop.owner-store.com', API_DOMAIN='api.owner-store.com',
                      ADMIN_DOMAIN='admin.owner-store.com', ACME_EMAIL='ops@owner-store.com',
                      NEXT_PUBLIC_SITE_URL='https://shop.owner-store.com',
                      NEXT_PUBLIC_API_URL='https://api.owner-store.com/api/v1',
                      VITE_API_URL='https://api.owner-store.com/api/v1', ALLOWED_HOSTS='api.owner-store.com,localhost',
                      CORS_ALLOWED_ORIGINS='https://shop.owner-store.com,https://admin.owner-store.com',
                      CSRF_TRUSTED_ORIGINS='https://shop.owner-store.com,https://admin.owner-store.com')
        return values

    def test_compose_uses_selected_file_values_without_inherited_config_overrides(self):
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / 'private.env'
            env_file.write_text('\n'.join(f'{key}={value}' for key, value in self.valid().items()), encoding='utf-8')
            with patch.dict(os.environ, {'SMS_PROVIDER': 'console', 'SECRET_KEY': 'parent-secret',
                                          'COMPOSE_PROFILES': 'tls', 'COMPOSE_FILE': 'elsewhere.yml',
                                          'COMPOSE_PROJECT_NAME': 'unselected-project'}), patch.object(prod.subprocess, 'run') as child:
                prod.run(prod.compose_base(env_file, 'site-readiness') + ['config', '--quiet'])
            effective = child.call_args.kwargs['env']
            self.assertEqual(effective['SMS_PROVIDER'], 'kavenegar')
            self.assertEqual(effective['SECRET_KEY'], 'x' * 64)
            self.assertNotIn('COMPOSE_PROFILES', effective)
            self.assertNotIn('COMPOSE_FILE', effective)
            self.assertNotIn('COMPOSE_PROJECT_NAME', effective)
            self.assertIn('PATH', effective)

    def test_tls_configuration_requires_admin_origins_and_distinct_domains(self):
        self.assertEqual(prod.validate_env(self.tls_values(), tls=True)[0], [])
        for key in ('CORS_ALLOWED_ORIGINS', 'CSRF_TRUSTED_ORIGINS'):
            values = self.tls_values()
            values[key] = 'https://shop.owner-store.com'
            self.assertTrue(prod.validate_env(values, tls=True)[0])
        values = self.tls_values()
        values.update(STORE_DOMAIN='api.owner-store.com', ADMIN_DOMAIN='api.owner-store.com',
                      NEXT_PUBLIC_SITE_URL='https://api.owner-store.com',
                      CORS_ALLOWED_ORIGINS='https://api.owner-store.com', CSRF_TRUSTED_ORIGINS='https://api.owner-store.com')
        self.assertTrue(prod.validate_env(values, tls=True)[0])

    def test_site_origin_cannot_have_an_unsupported_path_or_tls_edge_port(self):
        values = self.tls_values()
        values['NEXT_PUBLIC_SITE_URL'] += '/shop'
        values['CORS_ALLOWED_ORIGINS'] += ',https://shop.owner-store.com/shop'
        self.assertTrue(prod.validate_env(values, tls=True)[0])
        values = self.tls_values()
        values.update(NEXT_PUBLIC_SITE_URL='https://shop.owner-store.com:8443',
                      CORS_ALLOWED_ORIGINS='https://shop.owner-store.com:8443,https://admin.owner-store.com',
                      CSRF_TRUSTED_ORIGINS='https://shop.owner-store.com:8443,https://admin.owner-store.com')
        self.assertTrue(prod.validate_env(values, tls=True)[0])
    def valid(self):
        return dict(SECRET_KEY='x' * 64, DB_PASSWORD='y' * 40, DEBUG='False',
                    NEXT_PUBLIC_API_URL='https://api.example.test/api/v1',
                    VITE_API_URL='https://api.example.test/api/v1', NEXT_PUBLIC_SITE_URL='https://store.example.test',
                    ALLOWED_HOSTS='api.example.test,localhost,127.0.0.1',
                    CORS_ALLOWED_ORIGINS='https://store.example.test,https://admin.example.test',
                    CSRF_TRUSTED_ORIGINS='https://store.example.test,https://admin.example.test',
                    SMS_PROVIDER='kavenegar', PAYMENT_PROVIDER='zarinpal', ZARINPAL_SANDBOX='False',
                    SECURE_SSL_REDIRECT='True', SESSION_COOKIE_SECURE='True', CSRF_COOKIE_SECURE='True',
                    USE_X_FORWARDED_PROTO='True', USE_X_FORWARDED_HOST='True', SECURE_HSTS_SECONDS='31536000')

    def test_generation_never_overwrites_and_secrets_are_distinct(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / '.local' / 'prod.env'
            prod.generate_env(target)
            original = target.read_bytes()
            values = prod.read_env(target)
            self.assertGreaterEqual(len(values['SECRET_KEY']), 50)
            self.assertNotEqual(values['SECRET_KEY'], values['DB_PASSWORD'])
            with self.assertRaises(FileExistsError):
                prod.generate_env(target)
            self.assertEqual(target.read_bytes(), original)

    def test_validation_accepts_pending_providers_but_rejects_unsafe_flags_without_secrets(self):
        values = self.valid()
        errors, warnings = prod.validate_env(values)
        self.assertEqual(errors, [])
        self.assertEqual(len(warnings), 2)
        values.update(DEBUG='True', SECRET_KEY='sensitive-known-value', ALLOWED_HOSTS='*',
                      SMS_PROVIDER='console', PAYMENT_PROVIDER='demo')
        errors, _ = prod.validate_env(values)
        self.assertTrue(any('DEBUG' in x for x in errors))
        self.assertTrue(any('ALLOWED_HOSTS' in x for x in errors))
        self.assertNotIn('sensitive-known-value', ' '.join(errors))

    def test_validation_rejects_host_mismatch_credentials_and_public_http(self):
        for changes in ({'NEXT_PUBLIC_API_URL': 'http://api.example.test/api/v1'},
                        {'ALLOWED_HOSTS': 'localhost'},
                        {'VITE_API_URL': 'https://user:pass@api.example.test/api/v1'},
                        {'CORS_ALLOWED_ORIGINS': 'https://store.example.test/path'}):
            with self.subTest(changes=changes):
                values = self.valid()
                values.update(changes)
                self.assertTrue(prod.validate_env(values)[0])

    def test_restore_requires_project_confirmation_and_verified_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / 'database.dump').write_bytes(b'PGDMP\x00fixture')
            with tarfile.open(folder / 'media.tar.gz', 'w:gz') as archive:
                item = tarfile.TarInfo('products/image.png')
                item.size = 3
                archive.addfile(item, io.BytesIO(b'png'))
            prod.write_manifest(folder, 'shop-prod')
            with self.assertRaises(ValueError):
                prod.verify_backup(folder, 'other-project', 'shop-prod')
            prod.verify_backup(folder, 'shop-prod', 'shop-prod')
            (folder / 'database.dump').write_bytes(b'changed')
            with self.assertRaises(ValueError):
                prod.verify_backup(folder, 'shop-prod', 'shop-prod')

    def test_backup_rejects_archive_traversal_and_symlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / 'database.dump').write_bytes(b'PGDMPfixture')
            for name, link in [('../outside', False), ('/etc/passwd', False), ('safe-link', True)]:
                with self.subTest(name=name):
                    with tarfile.open(folder / 'media.tar.gz', 'w:gz') as archive:
                        item = tarfile.TarInfo(name)
                        if link:
                            item.type = tarfile.SYMTYPE
                            item.linkname = '/outside'
                        archive.addfile(item)
                    prod.write_manifest(folder, 'shop-prod')
                    with self.assertRaises(ValueError):
                        prod.verify_backup(folder, 'shop-prod', 'shop-prod')

    def test_fixture_refuses_unmarked_production_project(self):
        for name in ('production', 'shop-prod', 'site-readiness-other'):
            with self.assertRaises(ValueError):
                prod.require_verification_project(name)
        prod.require_verification_project('site-readiness')
        prod.require_verification_project('site-verify-ci-123')

    def test_restore_bad_confirmation_never_stops_or_changes_selected_stack(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(prod, 'run') as docker:
            with self.assertRaises(ValueError):
                prod.restore(['docker', 'compose', '-p', 'shop-prod'], Path(tmp), 'shop-prod', 'another-project')
            docker.assert_not_called()

    def test_backup_existing_destination_never_stops_selected_stack(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(prod, 'run') as docker:
            with self.assertRaises(FileExistsError):
                prod.backup(['docker', 'compose', '-p', 'shop-prod'], Path(tmp), 'shop-prod')
            docker.assert_not_called()

    def test_validation_rejects_bad_hostnames_negative_hsts_and_conflicting_ports(self):
        for changes in ({'ALLOWED_HOSTS': '.example.test,127.0.0.1'},
                        {'ALLOWED_HOSTS': 'api..example.test,127.0.0.1'},
                        {'SECURE_HSTS_SECONDS': '-1'},
                        {'BACKEND_HOST_PORT': '13000', 'FRONTEND_HOST_PORT': '13000'},
                        {'ADMIN_HOST_PORT': '70000'}):
            with self.subTest(changes=changes):
                values = self.valid()
                values.update(changes)
                self.assertTrue(prod.validate_env(values)[0])


if __name__ == '__main__':
    unittest.main()
