import importlib.util
from pathlib import Path
import unittest


SCRIPT = Path(__file__).with_name('verify_tls_edge.py')


class TLSVerificationSafetyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        specification = importlib.util.spec_from_file_location('verify_tls_edge', SCRIPT)
        cls.module = importlib.util.module_from_spec(specification)
        specification.loader.exec_module(cls.module)

    def test_existing_or_ambiguous_project_names_are_rejected(self):
        for name in ('site', 'production', 'site-readiness-extra', 'site-verify-',
                     'site-verify-ci;echo unsafe', ''):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.module.validate_project(name)
        for name in ('site-readiness', 'site-verify-ci', 'site-verify-20261027'):
            self.module.validate_project(name)

    def test_temporary_configuration_changes_only_the_certificate_issuer(self):
        source = Path(__file__).parents[1].joinpath('Caddyfile').read_text(encoding='utf-8')
        generated = self.module.local_certs_config(source)
        self.assertEqual(generated.replace('\tlocal_certs\n', '', 1), source)
        self.assertEqual(generated.count('\tlocal_certs\n'), 1)

    def test_configuration_without_global_block_is_rejected(self):
        with self.assertRaises(ValueError):
            self.module.local_certs_config('example.test {\n respond ok\n}\n')


if __name__ == '__main__':
    unittest.main()
