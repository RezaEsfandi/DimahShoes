from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import OTPVerification
from .sessions import ADMIN, COOKIE_NAMES, COOKIE_PATH, CUSTOMER, issue

ORIGIN = 'http://localhost:3300'
REFRESH, LOGOUT, ADMIN_REFRESH = ('/api/v1/auth/' + path for path in ('refresh/', 'logout/', 'admin/refresh/'))


class CookieSessionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user(mobile='09121234567', full_name='سارا')
        self.staff = get_user_model().objects.create_user(
            mobile='09127654321', email='staff@example.com', password='long-staff-password', is_staff=True)
        self.client = APIClient(enforce_csrf_checks=True)

    def post(self, url, origin=ORIGIN, **extra):
        return self.client.post(url, **({'HTTP_ORIGIN': origin} if origin else {}), **extra)

    def sign_in(self):
        otp = OTPVerification.create_otp(self.user.mobile)
        return self.client.post('/api/v1/auth/verify-otp/', {'mobile': self.user.mobile, 'code': otp.code}, format='json')

    def test_login_keeps_the_refresh_token_out_of_reach_of_scripts(self):
        response = self.sign_in()
        cookie = response.cookies[COOKIE_NAMES[CUSTOMER]]
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], 'Strict')
        self.assertEqual(cookie['path'], COOKIE_PATH)
        self.assertNotIn(cookie.value, response.content.decode())
        with override_settings(SESSION_COOKIE_SECURE=True):
            cache.clear()
            self.assertTrue(self.sign_in().cookies[COOKIE_NAMES[CUSTOMER]]['secure'])

    def test_refresh_rotates_and_a_replayed_cookie_is_refused(self):
        self.sign_in()
        used = self.client.cookies[COOKIE_NAMES[CUSTOMER]].value
        response = self.post(REFRESH)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['full_name'], 'سارا')
        profile = self.client.get('/api/v1/auth/profile/', HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
        self.assertEqual(profile.status_code, 200)
        self.client.cookies[COOKIE_NAMES[CUSTOMER]] = used
        self.assertEqual(self.post(REFRESH).status_code, 401)

    def test_foreign_or_missing_origin_is_refused(self):
        self.sign_in()
        for origin in ('https://evil.example', 'null', None, ORIGIN + '.evil.example'):
            with self.subTest(origin=origin):
                self.assertEqual(self.post(REFRESH, origin=origin).status_code, 403)
                self.assertEqual(self.post(LOGOUT, origin=origin).status_code, 403)
        self.assertEqual(self.post(REFRESH).status_code, 200)

    def test_logout_revokes_the_session(self):
        self.sign_in()
        used = self.client.cookies[COOKIE_NAMES[CUSTOMER]].value
        self.assertEqual(self.post(LOGOUT).cookies[COOKIE_NAMES[CUSTOMER]].value, '')
        self.client.cookies[COOKIE_NAMES[CUSTOMER]] = used
        self.assertEqual(self.post(REFRESH).status_code, 401)

    def test_customer_cookie_cannot_open_a_staff_session(self):
        self.client.cookies[COOKIE_NAMES[ADMIN]] = str(issue(self.staff, CUSTOMER))
        self.assertEqual(self.post(ADMIN_REFRESH).status_code, 401)
        self.client.cookies[COOKIE_NAMES[ADMIN]] = str(issue(self.user, ADMIN))
        self.assertEqual(self.post(ADMIN_REFRESH).status_code, 401)
        self.client.cookies[COOKIE_NAMES[ADMIN]] = str(issue(self.staff, ADMIN))
        self.assertEqual(self.post(ADMIN_REFRESH).status_code, 200)

    def test_password_change_and_deactivation_end_existing_sessions(self):
        token = issue(self.staff, ADMIN)
        self.staff.set_password('another-long-password')
        self.staff.save()
        self.client.cookies[COOKIE_NAMES[ADMIN]] = str(token)
        self.assertEqual(self.post(ADMIN_REFRESH).status_code, 401)
        dashboard = self.client.get('/api/v1/admin/orders/dashboard/', HTTP_AUTHORIZATION=f'Bearer {token.access_token}')
        self.assertEqual(dashboard.status_code, 401)
        self.staff.is_active = False
        self.staff.save()
        self.client.cookies[COOKIE_NAMES[ADMIN]] = str(issue(self.staff, ADMIN))
        self.assertEqual(self.post(ADMIN_REFRESH).status_code, 401)


class PublicFormTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    @override_settings(FORM_IP_LIMIT=2)
    def test_forms_are_limited_per_address_and_ignore_forged_forwarding(self):
        message = {'name': 'x', 'email': 'x@example.com', 'subject': 's', 'message': 'm'}
        codes = [self.client.post('/api/v1/auth/contact/', message, format='json',
                                  HTTP_X_FORWARDED_FOR=f'10.0.0.{index}').status_code for index in range(3)]
        self.assertEqual(codes, [201, 201, 429])

    def test_newsletter_rejects_malformed_bodies(self):
        for body in ({'email': 5}, {'email': ['a@b.co']}, {'email': 'nope'}, {}, ['a']):
            with self.subTest(body=body):
                self.assertEqual(self.client.post('/api/v1/auth/newsletter/', body, format='json').status_code, 400)
