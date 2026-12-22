from unittest.mock import patch

from django.test import TestCase
from django.test import override_settings
from rest_framework.test import APIClient

from django.contrib.auth import get_user_model
from accounts.models import Address
from orders.models import Cart, CartItem, Order
from payments.models import Payment
from products.models import Category, Color, Product, ProductVariant, Size

User = get_user_model()


@override_settings(DEBUG=True, PAYMENT_PROVIDER='demo', SMS_PROVIDER='console')
class DemoPaymentTest(TestCase):
    def setUp(self):
        PaymentStockFinalizationTest.setUp(self)
        self.payment.delete()

    def initiate(self):
        return self.client.post('/api/v1/payments/initiate/', {
            'order_id': self.order.id, 'callback_url': 'http://localhost:3300/payment/verify'
        }, format='json')

    def test_demo_approval_finalizes_stock_once(self):
        response = self.initiate()
        self.assertEqual(response.status_code, 200)
        self.assertIn('/payment/demo?', response.data['payment_url'])
        authority = response.data['authority']
        premature = self.client.post('/api/v1/payments/verify/', {'authority': authority})
        self.assertEqual(premature.status_code, 400)
        approved = self.client.post('/api/v1/payments/demo/', {'authority': authority, 'outcome': 'approved'})
        self.assertEqual(approved.status_code, 200)
        recovery = self.client.get('/api/v1/payments/demo/', {'authority': authority})
        self.assertEqual(recovery.data['outcome'], 'approved')
        self.assertIn('Status=OK', recovery.data['callback_url'])
        for _ in range(2):
            verified = self.client.post('/api/v1/payments/verify/', {'authority': authority})
            self.assertEqual(verified.status_code, 200)
            self.assertTrue(verified.data['success'])
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 1)
        self.assertEqual(self.variant.reserved_stock, 0)

    def test_failed_demo_does_not_consume_stock_and_allows_retry(self):
        authority = self.initiate().data['authority']
        response = self.client.post('/api/v1/payments/demo/', {'authority': authority, 'outcome': 'failed'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('Status=NOK', response.data['callback_url'])
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 3)
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertNotEqual(self.initiate().data['authority'], authority)

    def test_demo_other_customer_cannot_confirm_payment(self):
        authority = self.initiate().data['authority']
        self.client.force_authenticate(User.objects.create_user(mobile='09120000003'))
        response = self.client.post('/api/v1/payments/demo/', {'authority': authority, 'outcome': 'approved'})
        self.assertEqual(response.status_code, 404)

    def test_payment_rejects_untrusted_callback_origin(self):
        response = self.client.post('/api/v1/payments/initiate/', {
            'order_id': self.order.pk, 'callback_url': 'https://attacker.example/payment/verify'
        }, format='json')
        self.assertEqual(response.status_code, 400)

    @override_settings(DEBUG=False)
    def test_demo_is_unavailable_in_production(self):
        response = self.initiate()
        self.assertEqual(response.status_code, 503)
        response = self.client.post('/api/v1/payments/demo/', {'authority': 'x', 'outcome': 'approved'})
        self.assertEqual(response.status_code, 404)


# Gateway calls are mocked below; never inherit credentials from a local .env.
@override_settings(PAYMENT_PROVIDER='zarinpal', SMS_PROVIDER='console',
                   ZARINPAL_MERCHANT_ID='00000000-0000-4000-8000-000000000001')
class PaymentStockFinalizationTest(TestCase):
    @patch('payments.views.send_order_notification_to_owner')
    @patch('payments.views.verify_zarinpal_payment', return_value=(True, 'REF-TWO', '', None))
    def test_sales_count_sums_multiple_variants_of_one_product(self, verify_mock, notify_mock):
        from orders.models import OrderItem
        product = self.variant.product
        size = Size.objects.create(name='5Y')
        second = ProductVariant.objects.create(product=product, size=size, color=self.variant.color,
                                                sku='DRESS-5Y-PINK', price=300000, stock=3, reserved_stock=1)
        OrderItem.objects.create(order=self.order, variant=second, product_name=product.name, sku=second.sku,
                                 size_name='5Y', color_name='Pink', price=300000, quantity=1)
        response = self.client.post('/api/v1/payments/verify/', {'authority': self.payment.authority})
        self.assertEqual(response.status_code, 200)
        product.refresh_from_db()
        self.assertEqual(product.sales_count, 3)

    def setUp(self):
        self.user = User.objects.create_user(mobile='09122222222')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

        category = Category.objects.create(name='Dress', slug='dress')
        product = Product.objects.create(
            name='Dress',
            slug='dress-product',
            category=category,
            gender='girl',
            age_group='preschool',
            base_price=300000,
        )
        size = Size.objects.create(name='4Y')
        color = Color.objects.create(name='Pink', hex_code='#ff77aa')
        self.variant = ProductVariant.objects.create(
            product=product,
            size=size,
            color=color,
            sku='DRESS-4Y-PINK',
            price=300000,
            stock=3,
        )
        address = Address.objects.create(
            user=self.user,
            title='Home',
            full_name='Buyer',
            mobile=self.user.mobile,
            province='Tehran',
            city='Tehran',
            address='Test',
            postal_code='1234567890',
        )
        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, variant=self.variant, quantity=2)
        response = self.client.post(
            '/api/v1/orders/create_order/',
            {'address_id': address.id},
            format='json',
        )
        self.order = Order.objects.get(id=response.data['id'])
        self.payment = Payment.objects.create(
            user=self.user,
            order=self.order,
            amount=self.order.total,
            gateway='zarinpal',
            authority='AUTH-TEST',
            status='pending',
        )

    @patch('payments.views.send_order_notification_to_owner')
    @patch('payments.views.verify_zarinpal_payment')
    def test_successful_payment_consumes_reserved_stock_once(self, verify_mock, notify_mock):
        verify_mock.return_value = (True, 'REF-1', 'TRACK-1', None)

        response = self.client.post(
            '/api/v1/payments/verify/',
            {'authority': 'AUTH-TEST'},
            format='json',
        )
        self.assertEqual(response.status_code, 200)

        self.variant.refresh_from_db()
        self.order.refresh_from_db()
        self.payment.refresh_from_db()

        self.assertEqual(self.order.status, 'paid')
        self.assertEqual(self.payment.status, 'success')
        self.assertEqual(self.variant.stock, 1)
        self.assertEqual(self.variant.reserved_stock, 0)

        second = self.client.post(
            '/api/v1/payments/verify/',
            {'authority': 'AUTH-TEST'},
            format='json',
        )
        self.assertEqual(second.status_code, 200)

        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 1)
        self.assertEqual(self.variant.reserved_stock, 0)

    def test_paid_order_cannot_be_cancelled_without_refund(self):
        self.order.status = 'paid'
        self.order.save(update_fields=['status'])

        response = self.client.post(f'/api/v1/orders/{self.order.id}/cancel/')
        self.assertEqual(response.status_code, 400)

        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 3)
        self.assertEqual(self.variant.reserved_stock, 2)


    def test_order_with_active_payment_cannot_be_cancelled(self):
        response = self.client.post(f'/api/v1/orders/{self.order.id}/cancel/')
        self.assertEqual(response.status_code, 409)

        self.variant.refresh_from_db()
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'pending')
        self.assertEqual(self.variant.stock, 3)
        self.assertEqual(self.variant.reserved_stock, 2)

    @patch('payments.views.initiate_zarinpal_payment')
    def test_initiate_reuses_existing_pending_payment(self, initiate_mock):
        response = self.client.post(
            '/api/v1/payments/initiate/',
            {
                'order_id': self.order.id,
                'callback_url': 'http://localhost:3300/payment/verify',
            },
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['payment_id'], self.payment.id)
        self.assertEqual(response.data['authority'], self.payment.authority)
        initiate_mock.assert_not_called()
