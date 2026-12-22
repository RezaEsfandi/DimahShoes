from django.test import TestCase
from django.test import override_settings


class DevelopmentOTPTest(TestCase):
    def test_subscriber_management_requires_staff_and_can_deactivate(self):
        from rest_framework.test import APIClient
        from django.contrib.auth import get_user_model
        from accounts.models import NewsletterSubscriber
        subscriber = NewsletterSubscriber.objects.create(email='reader@example.test')
        client = APIClient()
        self.assertIn(client.get('/api/v1/auth/admin/subscribers/').status_code, [401, 403])
        admin = get_user_model().objects.create_superuser(mobile='09120000007', password='test-password')
        client.force_authenticate(admin)
        response = client.patch(f'/api/v1/auth/admin/subscribers/{subscriber.pk}/', {'is_active': False}, format='json')
        self.assertEqual(response.status_code, 200)
        subscriber.refresh_from_db()
        self.assertFalse(subscriber.is_active)

    @override_settings(DEBUG=True, PAYMENT_PROVIDER='demo', SMS_PROVIDER='console')
    def test_public_runtime_config_identifies_demo_without_credentials(self):
        response = self.client.get('/api/v1/auth/store-config/')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['demo_mode'])
        self.assertNotIn('api_key', response.json())

    @override_settings(DEBUG=True, SMS_PROVIDER='console')
    def test_console_otp_can_be_used_for_local_login(self):
        from rest_framework.test import APIClient
        client = APIClient()
        response = client.post('/api/v1/auth/send-otp/', {'mobile': '09120000004'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['development_code']), 6)
        login = client.post('/api/v1/auth/verify-otp/', {'mobile': '09120000004', 'code': response.data['development_code']})
        self.assertEqual(login.status_code, 200)
        self.assertIn('access', login.data)

    @override_settings(DEBUG=False, SMS_PROVIDER='console')
    def test_production_never_exposes_development_otp(self):
        from rest_framework.test import APIClient
        response = APIClient().post('/api/v1/auth/send-otp/', {'mobile': '09120000005'})
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('development_code', response.data)
from django.contrib.auth import get_user_model
from .models import OTPVerification, Address

User = get_user_model()


class UserModelTest(TestCase):
    def test_create_user(self):
        user = User.objects.create_user(mobile='09123456789')
        self.assertEqual(user.mobile, '09123456789')
        self.assertTrue(user.is_active)
        self.assertFalse(user.is_staff)

    def test_create_superuser(self):
        user = User.objects.create_superuser(
            mobile='09123456789',
            password='testpass123'
        )
        self.assertTrue(user.is_superuser)
        self.assertTrue(user.is_staff)


class OTPVerificationTest(TestCase):
    def test_create_otp(self):
        otp = OTPVerification.create_otp('09123456789')
        self.assertEqual(len(otp.code), 6)
        self.assertFalse(otp.is_verified)
        self.assertFalse(otp.is_expired())


from rest_framework.test import APIClient


class AdminLoginSecurityTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = '/api/v1/auth/admin/login/'

    def test_unknown_email_does_not_create_admin(self):
        response = self.client.post(
            self.url,
            {'email': 'missing@example.com', 'password': 'anything'},
            format='json',
        )

        self.assertEqual(response.status_code, 401)
        self.assertFalse(User.objects.filter(email='missing@example.com').exists())

    def test_non_staff_user_cannot_use_admin_login(self):
        User.objects.create_user(
            mobile='09120000001',
            email='user@example.com',
            password='safe-password',
        )

        response = self.client.post(
            self.url,
            {'email': 'user@example.com', 'password': 'safe-password'},
            format='json',
        )

        self.assertEqual(response.status_code, 401)

    def test_staff_user_can_login_with_existing_password(self):
        user = User.objects.create_user(
            mobile='09120000002',
            email='admin@example.com',
            password='safe-password',
            is_staff=True,
        )

        response = self.client.post(
            self.url,
            {'email': 'admin@example.com', 'password': 'safe-password'},
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn('access', response.data)
        self.assertNotIn('refresh', response.data)
        user.refresh_from_db()
        self.assertTrue(user.check_password('safe-password'))


class PublicSiteAndAdminCustomerTest(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_newsletter_subscription_is_idempotent_and_contact_is_saved(self):
        first = self.client.post('/api/v1/auth/newsletter/', {'email': 'news@example.com'}, format='json')
        second = self.client.post('/api/v1/auth/newsletter/', {'email': 'news@example.com'}, format='json')
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.data, first.data)

        from .models import NewsletterSubscriber, ContactMessage
        self.assertEqual(NewsletterSubscriber.objects.filter(email='news@example.com').count(), 1)

        contact = self.client.post('/api/v1/auth/contact/', {
            'name': 'Test User',
            'email': 'contact@example.com',
            'mobile': '09120000000',
            'subject': 'Question',
            'message': 'Hello',
        }, format='json')
        self.assertEqual(contact.status_code, 201)
        self.assertEqual(ContactMessage.objects.count(), 1)

    def test_admin_can_list_and_disable_customers(self):
        customer = User.objects.create_user(mobile='09127777777', full_name='Customer')
        admin = User.objects.create_superuser(
            mobile='09128888888',
            email='admin-customers@example.com',
            password='safe-password',
        )

        denied = self.client.get('/api/v1/auth/admin/customers/')
        self.assertIn(denied.status_code, [401, 403])

        self.client.force_authenticate(admin)
        listing = self.client.get('/api/v1/auth/admin/customers/')
        self.assertEqual(listing.status_code, 200)
        data = listing.data['results'][0]
        self.assertIn('orders_count', data)
        self.assertIn('total_spent', data)

        updated = self.client.patch(
            f'/api/v1/auth/admin/customers/{customer.id}/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(updated.status_code, 200)
        customer.refresh_from_db()
        self.assertFalse(customer.is_active)
