import io
import os
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command, CommandError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import OTPVerification
from orders.models import ShippingMethod


class ProductionBootstrapTests(TestCase):
    def config(self):
        return patch.dict(os.environ, {'BOOTSTRAP_ADMIN_EMAIL': 'owner@example.test',
                          'BOOTSTRAP_ADMIN_MOBILE': '09123456789',
                          'BOOTSTRAP_ADMIN_PASSWORD': 'Random!long-production-password-72634'})

    def test_creates_admin_without_catalog_or_shipping_and_does_not_reset_password(self):
        with self.config():
            call_command('bootstrap_production', stdout=io.StringIO())
            user = get_user_model().objects.get(email='owner@example.test')
            self.assertTrue(user.is_superuser and user.is_staff)
            self.assertTrue(user.check_password('Random!long-production-password-72634'))
            original = user.password
            call_command('bootstrap_production', stdout=io.StringIO())
            user.refresh_from_db()
            self.assertEqual(user.password, original)
            self.assertEqual(ShippingMethod.objects.count(), 0)

    def test_refuses_promoting_existing_nonstaff_account(self):
        get_user_model().objects.create_user(mobile='09123456789', email='customer@example.test')
        with self.config(), self.assertRaises(CommandError):
            call_command('bootstrap_production', stdout=io.StringIO())
        self.assertFalse(get_user_model().objects.get(mobile='09123456789').is_staff)

    @override_settings(DEBUG=False, SMS_PROVIDER='kavenegar', KAVENEGAR_API_KEY='')
    def test_missing_sms_credentials_returns_unavailable_without_creating_otp(self):
        response = APIClient().post('/api/v1/auth/send-otp/', {'mobile': '09123456789'})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(OTPVerification.objects.count(), 0)
        self.assertNotIn('development_code', response.data)

    @override_settings(DEBUG=False, PAYMENT_PROVIDER='zarinpal', ZARINPAL_MERCHANT_ID='')
    def test_missing_payment_credentials_returns_unavailable_before_order_creation(self):
        user = get_user_model().objects.create_user(mobile='09123456789')
        client = APIClient()
        client.force_authenticate(user)
        response = client.post('/api/v1/payments/initiate/', {}, format='json')
        self.assertEqual(response.status_code, 503)

    @override_settings(DEBUG=False, PAYMENT_PROVIDER='zarinpal', ZARINPAL_MERCHANT_ID='')
    def test_pending_payment_verification_without_credentials_preserves_payment_without_network(self):
        from orders.models import Order
        from payments.models import Payment
        user = get_user_model().objects.create_user(mobile='09123456789')
        order = Order.objects.create(user=user, order_number='production-guard', subtotal=100, total=100)
        payment = Payment.objects.create(user=user, order=order, amount=100, gateway='zarinpal', authority='missing-provider-fixture')
        client = APIClient()
        client.force_authenticate(user)
        with patch('payments.settlement.verify_zarinpal_payment', return_value=(False, None, None, 'Unavailable')) as provider:
            response = client.post('/api/v1/payments/verify/', {'authority': payment.authority}, format='json')
            self.assertEqual(response.status_code, 503)
            provider.assert_not_called()
        payment.refresh_from_db()
        self.assertEqual(payment.status, 'pending')
