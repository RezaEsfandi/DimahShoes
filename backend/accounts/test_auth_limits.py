"""Auth guards use persistent OTP claims and cache limits without development bypasses."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import OTPVerification


@override_settings(DEBUG=True, SMS_PROVIDER='console', AUTH_OTP_MAX_ATTEMPTS=5,
                   AUTH_SEND_IP_LIMIT=10, AUTH_VERIFY_IP_LIMIT=50, AUTH_ADMIN_FAILURE_LIMIT=3,
                   AUTH_TRUST_PROXY_IP=False,
                   CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'auth-security-tests'}})
class AuthenticationGuardTests(TestCase):
    def setUp(self):
        cache.clear()
        stable_window = patch('accounts.auth_limits._window_id', return_value=12345)
        stable_window.start()
        self.addCleanup(stable_window.stop)
        self.client = APIClient()
        self.mobile = '09123456789'

    def tearDown(self):
        cache.clear()

    def verify(self, code):
        return self.client.post('/api/v1/auth/verify-otp/', {'mobile': self.mobile, 'code': code}, format='json')

    def test_five_wrong_codes_lock_the_issued_code_without_creating_a_user(self):
        otp = OTPVerification.create_otp(self.mobile)
        wrong = '000000' if otp.code != '000000' else '999999'
        for _ in range(5):
            self.assertEqual(self.verify(wrong).status_code, 400)
        self.assertEqual(self.verify(otp.code).status_code, 400)
        otp.refresh_from_db()
        self.assertEqual(otp.attempts, 5)
        self.assertFalse(otp.is_verified)
        self.assertFalse(get_user_model().objects.filter(mobile=self.mobile).exists())

    def test_stale_instances_can_claim_one_code_only_once(self):
        otp = OTPVerification.create_otp(self.mobile)
        other = OTPVerification.objects.get(pk=otp.pk)
        self.assertTrue(otp.claim(otp.code))
        self.assertFalse(other.claim(otp.code))

    def test_successful_otp_cannot_be_replayed_for_another_token(self):
        otp = OTPVerification.create_otp(self.mobile)
        self.assertEqual(self.verify(otp.code).status_code, 200)
        self.assertEqual(self.verify(otp.code).status_code, 400)
        self.assertEqual(get_user_model().objects.filter(mobile=self.mobile).count(), 1)

    def test_inactive_customer_gets_no_tokens_from_valid_otp(self):
        get_user_model().objects.create_user(mobile=self.mobile, is_active=False)
        otp = OTPVerification.create_otp(self.mobile)
        response = self.verify(otp.code)
        self.assertEqual(response.status_code, 400)
        self.assertNotIn('access', response.data)
        self.assertNotIn('refresh', response.data)

    def test_resend_cooldown_preserves_the_first_code_even_from_another_ip(self):
        with patch('accounts.views.send_code', return_value=True) as sms:
            first = self.client.post('/api/v1/auth/send-otp/', {'mobile': self.mobile})
            self.assertEqual(first.status_code, 200)
            code = OTPVerification.objects.get(mobile=self.mobile).code
            second = self.client.post('/api/v1/auth/send-otp/', {'mobile': self.mobile}, REMOTE_ADDR='192.0.2.45')
            self.assertEqual(second.status_code, 429)
            self.assertEqual(sms.call_count, 1)
            self.assertEqual(OTPVerification.objects.get(mobile=self.mobile).code, code)

    @override_settings(AUTH_SEND_IP_LIMIT=2)
    def test_send_limit_ignores_untrusted_forwarding_header_spoofs(self):
        with patch('accounts.views.send_code', return_value=True):
            for number in range(3):
                response = self.client.post('/api/v1/auth/send-otp/', {'mobile': f'0912345678{number}'},
                                            HTTP_X_REAL_IP=f'192.0.2.{number + 1}', HTTP_X_FORWARDED_FOR=f'192.0.2.{number + 1}')
                self.assertEqual(response.status_code, 200 if number < 2 else 429)

    @override_settings(AUTH_VERIFY_IP_LIMIT=2)
    def test_verify_requests_are_bounded_per_ip_across_mobile_numbers(self):
        for number in range(3):
            response = self.client.post('/api/v1/auth/verify-otp/', {'mobile': f'0912345678{number}', 'code': '111111'})
            self.assertEqual(response.status_code, 400 if number < 2 else 429)

    def test_admin_successes_do_not_count_and_locked_ip_cannot_guess_even_the_correct_password(self):
        get_user_model().objects.create_superuser(mobile=self.mobile, email='owner@example.test', password='Correct-82645-password')
        url = '/api/v1/auth/admin/login/'
        for _ in range(4):
            good = self.client.post(url, {'email': 'owner@example.test', 'password': 'Correct-82645-password'})
            self.assertEqual(good.status_code, 200)
        for number in range(4):
            bad = self.client.post(url, {'email': 'owner@example.test', 'password': 'incorrect'})
            self.assertEqual(bad.status_code, 401 if number < 3 else 429)
        with patch('accounts.models.User.check_password') as password_check:
            self.assertEqual(self.client.post(url, {'email': 'owner@example.test', 'password': 'Correct-82645-password'}).status_code, 429)
            password_check.assert_not_called()
        self.assertEqual(self.client.post(url, {'email': 'owner@example.test', 'password': 'Correct-82645-password'},
                                         REMOTE_ADDR='192.0.2.3').status_code, 200)

    def test_admin_rejects_nonstring_credentials_as_bad_request(self):
        for payload in ({'email': [], 'password': 'something'}, {'email': {}, 'password': 'something'},
                        {'email': 'owner@example.test', 'password': ['secret']}, {'email': 123, 'password': True},
                        {'email': 'bad\x00email@example.test', 'password': 'incorrect'}):
            with self.subTest(payload=payload):
                self.assertEqual(self.client.post('/api/v1/auth/admin/login/', payload, format='json').status_code, 400)

    @override_settings(AUTH_ADMIN_IP_LIMIT=2, AUTH_ADMIN_IP_WINDOW=60)
    def test_admin_attempt_budget_cannot_be_bypassed_by_rotating_email_addresses(self):
        for number in range(3):
            response = self.client.post('/api/v1/auth/admin/login/',
                                        {'email': f'unknown-{number}@example.test', 'password': 'incorrect'})
            self.assertEqual(response.status_code, 401 if number < 2 else 429)

    def test_shared_cache_failure_closes_send_verify_and_valid_admin_login(self):
        get_user_model().objects.create_superuser(mobile=self.mobile, email='owner@example.test', password='Correct-82645-password')
        otp = OTPVerification.create_otp(self.mobile)
        with patch('django.core.cache.backends.locmem.LocMemCache.add', side_effect=ConnectionError('offline')), \
             patch('django.core.cache.backends.locmem.LocMemCache.get', side_effect=ConnectionError('offline')), \
             patch('accounts.views.send_code') as sms:
            send = self.client.post('/api/v1/auth/send-otp/', {'mobile': '09123456788'})
            verify = self.verify(otp.code)
            admin = self.client.post('/api/v1/auth/admin/login/', {'email': 'owner@example.test', 'password': 'Correct-82645-password'})
            self.assertEqual([send.status_code, verify.status_code, admin.status_code], [503, 503, 503])
            sms.assert_not_called()
        otp.refresh_from_db()
        self.assertFalse(otp.is_verified)

    def test_fixed_window_limits_reset_without_reusing_a_stale_counter_key(self):
        from accounts.auth_limits import require_rate
        from rest_framework.exceptions import Throttled
        with patch('accounts.auth_limits._window_id', return_value=42):
            require_rate('test-window', 'same-client', 1, 60)
            with self.assertRaises(Throttled):
                require_rate('test-window', 'same-client', 1, 60)
        with patch('accounts.auth_limits._window_id', return_value=43):
            require_rate('test-window', 'same-client', 1, 60)
