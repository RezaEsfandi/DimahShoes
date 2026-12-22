from django.test import TestCase
from django.contrib.auth import get_user_model
from .models import Cart, CartItem, Order
from products.models import Product, ProductVariant, Category, Size, Color

User = get_user_model()


class CartTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(mobile='09123456789')
        self.category = Category.objects.create(name='Test', slug='test')
        self.product = Product.objects.create(
            name='Test Product',
            slug='test-product',
            category=self.category,
            gender='boy',
            age_group='toddler',
            base_price=100000
        )
        size = Size.objects.create(name='M')
        color = Color.objects.create(name='Red', hex_code='#FF0000')
        self.variant = ProductVariant.objects.create(
            product=self.product,
            size=size,
            color=color,
            sku='TEST-M-RED',
            price=100000,
            stock=10
        )

    def test_create_cart(self):
        cart = Cart.objects.create(user=self.user)
        self.assertEqual(cart.total_items, 0)

    def test_add_to_cart(self):
        cart = Cart.objects.create(user=self.user)
        cart_item = CartItem.objects.create(
            cart=cart,
            variant=self.variant,
            quantity=2
        )
        self.assertEqual(cart.total_items, 2)
        self.assertEqual(cart.total_price, 200000)

    def test_cart_response_can_restore_product_metadata_after_new_login(self):
        from rest_framework.test import APIClient
        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, variant=self.variant, quantity=1)
        client = APIClient()
        client.force_authenticate(self.user)
        item = client.get('/api/v1/cart/').data['items'][0]
        self.assertEqual(item['product_name'], 'Test Product')
        self.assertEqual(item['product_slug'], 'test-product')

    def test_invalid_cart_quantities_cannot_corrupt_inventory_totals(self):
        from rest_framework.test import APIClient
        cart = Cart.objects.create(user=self.user)
        item = CartItem.objects.create(cart=cart, variant=self.variant, quantity=1)
        client = APIClient()
        client.force_authenticate(self.user)
        client.raise_request_exception = False
        for value in [-1, 0, 'bad', 1.5]:
            response = client.patch('/api/v1/cart/update_item/', {'item_id': item.pk, 'quantity': value}, format='json')
            self.assertEqual(response.status_code, 400)
        item.refresh_from_db()
        self.assertEqual(item.quantity, 1)


class OperationalValidationTest(TestCase):
    def test_shipping_rejects_invalid_estimate_range(self):
        from orders.serializers import ShippingMethodSerializer
        serializer = ShippingMethodSerializer(data={'name': 'Bad range', 'base_cost': 50000,
                                                    'estimated_days_min': 5, 'estimated_days_max': 2})
        self.assertFalse(serializer.is_valid())

    def test_coupon_rejects_percentage_above_one_hundred(self):
        from orders.serializers import CouponSerializer
        serializer = CouponSerializer(data={'code': 'BAD', 'discount_type': 'percentage', 'discount_value': 150,
                                            'valid_from': '2026-01-01T00:00:00Z', 'valid_until': '2027-01-01T00:00:00Z'})
        self.assertFalse(serializer.is_valid())


from rest_framework.test import APIClient
from accounts.models import Address


class OrderStockReservationTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(mobile='09121111111')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.category = Category.objects.create(name='Shoes', slug='shoes')
        self.product = Product.objects.create(
            name='Kids Shoes',
            slug='kids-shoes',
            category=self.category,
            gender='unisex',
            age_group='toddler',
            base_price=200000,
        )
        self.size = Size.objects.create(name='28')
        self.color = Color.objects.create(name='Black', hex_code='#000000')
        self.variant = ProductVariant.objects.create(
            product=self.product,
            size=self.size,
            color=self.color,
            sku='SHOE-28-BLK',
            price=200000,
            stock=5,
        )
        self.address = Address.objects.create(
            user=self.user,
            title='Home',
            full_name='Test User',
            mobile=self.user.mobile,
            province='Tehran',
            city='Tehran',
            address='Test address',
            postal_code='1234567890',
        )

    def _create_order(self, quantity=2):
        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, variant=self.variant, quantity=quantity)
        return self.client.post(
            '/api/v1/orders/create_order/',
            {'address_id': self.address.id},
            format='json',
        )

    def test_create_order_reserves_stock_without_reducing_stock(self):
        response = self._create_order(2)
        self.assertEqual(response.status_code, 201)

        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock, 5)
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertEqual(self.variant.available_stock, 3)

    def test_cancel_pending_order_releases_reservation_only(self):
        response = self._create_order(2)
        order_id = response.data['id']

        cancel_response = self.client.post(f'/api/v1/orders/{order_id}/cancel/')
        self.assertEqual(cancel_response.status_code, 200)

        self.variant.refresh_from_db()
        order = Order.objects.get(id=order_id)
        self.assertEqual(order.status, 'cancelled')
        self.assertEqual(self.variant.stock, 5)
        self.assertEqual(self.variant.reserved_stock, 0)

    def test_second_order_cannot_overbook_reserved_stock(self):
        first = self._create_order(4)
        self.assertEqual(first.status_code, 201)

        cart = Cart.objects.get(user=self.user)
        CartItem.objects.create(cart=cart, variant=self.variant, quantity=2)

        second = self.client.post(
            '/api/v1/orders/create_order/',
            {'address_id': self.address.id},
            format='json',
        )
        self.assertEqual(second.status_code, 400)

        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 4)
        self.assertEqual(self.variant.stock, 5)

    def test_admin_cannot_mark_unpaid_order_paid_via_generic_update(self):
        response = self._create_order(1)
        admin = User.objects.create_superuser(mobile='09120000011', password='test-password')
        self.client.force_authenticate(admin)
        updated = self.client.patch(f"/api/v1/admin/orders/{response.data['id']}/", {'status': 'paid'}, format='json')
        self.assertEqual(updated.status_code, 400)
        self.assertEqual(Order.objects.get(pk=response.data['id']).status, 'pending')

    def test_payment_labels_reflect_actual_payment_records(self):
        from payments.models import Payment
        from .serializers import OrderListSerializer, OrderDetailSerializer
        created = self._create_order(1)
        order = Order.objects.get(pk=created.data['id'])
        order.status = 'cancelled'
        order.save()
        for serializer in (OrderListSerializer, OrderDetailSerializer):
            self.assertEqual(serializer(order).data['payment_status'], 'cancelled')
        payment = Payment.objects.create(order=order, user=self.user, amount=order.total, status='failed')
        for state, label in [('failed', 'failed'), ('success', 'paid'), ('refunded', 'refunded')]:
            payment.status = state
            payment.save()
            for serializer in (OrderListSerializer, OrderDetailSerializer):
                self.assertEqual(serializer(order).data['payment_status'], label)

    def test_admin_notification_uses_console_in_demo(self):
        from django.test import override_settings
        response = self._create_order(1)
        admin = User.objects.create_superuser(mobile='09120000012', password='test-password')
        self.client.force_authenticate(admin)
        with override_settings(DEBUG=True, SMS_PROVIDER='console'):
            notified = self.client.post(f"/api/v1/admin/orders/{response.data['id']}/notify_customer/")
        self.assertEqual(notified.status_code, 200)
        self.assertTrue(notified.data['simulated'])

    def test_admin_cancels_unpaid_order_once_and_releases_stock(self):
        created = self._create_order(2)
        order_id = created.data['id']
        admin = User.objects.create_superuser(mobile='09120000013', password='test-password')
        self.client.force_authenticate(admin)
        url = f'/api/v1/admin/orders/{order_id}/update_status/'
        result = self.client.patch(url, {'status': 'cancelled'}, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data['payment_status'], 'cancelled')
        self.assertEqual(self.client.patch(url, {'status': 'cancelled'}, format='json').status_code, 400)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 0)
        self.assertEqual(self.variant.stock, 5)

    def test_admin_cannot_cancel_an_order_with_active_payment(self):
        from payments.models import Payment
        created = self._create_order(2)
        order = Order.objects.get(pk=created.data['id'])
        Payment.objects.create(order=order, user=self.user, amount=order.total, status='pending')
        admin = User.objects.create_superuser(mobile='09120000014', password='test-password')
        self.client.force_authenticate(admin)
        result = self.client.patch(f'/api/v1/admin/orders/{order.pk}/update_status/', {'status': 'cancelled'}, format='json')
        self.assertEqual(result.status_code, 409)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)


class AdminDashboardApiTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            mobile='09126666666',
            email='dashboard@example.com',
            password='safe-password',
        )

    def test_dashboard_requires_admin_and_returns_real_metrics_shape(self):
        denied = self.client.get('/api/v1/admin/orders/dashboard/')
        self.assertIn(denied.status_code, [401, 403])

        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/v1/admin/orders/dashboard/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('totalSales', response.data)
        self.assertIn('totalOrders', response.data)
        self.assertIn('totalProducts', response.data)
        self.assertIn('totalUsers', response.data)
        self.assertIn('recentOrders', response.data)
        self.assertIn('lowStockProducts', response.data)
        self.assertIn('categoryData', response.data)

        chart = self.client.get('/api/v1/admin/orders/sales_chart/?days=7')
        self.assertEqual(chart.status_code, 200)
        self.assertEqual(len(chart.data), 7)


class CouponAndShippingCheckoutTest(TestCase):
    def setUp(self):
        from django.utils import timezone
        from datetime import timedelta
        from .models import Coupon, ShippingMethod

        self.client = APIClient()
        self.user = User.objects.create_user(mobile='09123335555')
        self.client.force_authenticate(self.user)
        category = Category.objects.create(name='Coupon Cat', slug='coupon-cat')
        product = Product.objects.create(
            name='Coupon Product',
            slug='coupon-product',
            category=category,
            description='Test',
            gender='unisex',
            age_group='toddler',
            base_price=200000,
        )
        size = Size.objects.create(name='Coupon Size')
        color = Color.objects.create(name='Coupon Color', hex_code='#222222')
        self.variant = ProductVariant.objects.create(
            product=product,
            size=size,
            color=color,
            sku='COUPON-SKU',
            price=200000,
            stock=5,
        )
        self.address = Address.objects.create(
            user=self.user,
            title='Home',
            full_name='Buyer',
            mobile=self.user.mobile,
            province='Tehran',
            city='Tehran',
            address='Test',
            postal_code='1234567890',
        )
        self.shipping = ShippingMethod.objects.create(
            name='Express',
            base_cost=30000,
            estimated_days_min=1,
            estimated_days_max=2,
        )
        self.coupon = Coupon.objects.create(
            code='SAVE10',
            discount_type='percentage',
            discount_value=10,
            min_purchase_amount=100000,
            usage_limit=5,
            usage_limit_per_user=1,
            valid_from=timezone.now() - timedelta(days=1),
            valid_until=timezone.now() + timedelta(days=1),
        )

    def test_coupon_validation_and_checkout_apply_real_shipping(self):
        validate = self.client.post('/api/v1/coupons/validate/', {
            'code': 'SAVE10',
            'subtotal': 400000,
        }, format='json')
        self.assertEqual(validate.status_code, 200)
        self.assertEqual(validate.data['discount'], 40000)

        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, variant=self.variant, quantity=2)

        created = self.client.post('/api/v1/orders/create_order/', {
            'address_id': self.address.id,
            'coupon_code': 'SAVE10',
            'shipping_method_id': self.shipping.id,
        }, format='json')
        self.assertEqual(created.status_code, 201)

        order = Order.objects.get(id=created.data['id'])
        self.assertEqual(order.shipping_cost, 30000)
        self.assertEqual(order.discount, 40000)
        self.assertEqual(order.total, 390000)
        self.assertEqual(order.coupon_id, self.coupon.id)
        self.assertEqual(order.shipping_method_id, self.shipping.id)

        self.coupon.refresh_from_db()
        self.assertEqual(self.coupon.usage_count, 1)

        cancelled = self.client.post(f'/api/v1/orders/{order.id}/cancel/')
        self.assertEqual(cancelled.status_code, 200)
        self.coupon.refresh_from_db()
        self.assertEqual(self.coupon.usage_count, 0)

    def test_shipping_methods_are_public(self):
        self.client.force_authenticate(user=None)
        response = self.client.get('/api/v1/shipping-methods/')
        self.assertEqual(response.status_code, 200)


class BoughtColourImageTests(TestCase):
    def test_cart_shows_the_picture_of_the_chosen_colour(self):
        from products.models import Category, Color, Product, ProductImage, ProductVariant
        product = Product.objects.create(name='Shoe', slug='shoe-colour', category=Category.objects.create(name='C', slug='c-colour'), base_price=100)
        red, black = (Color.objects.create(name=name, hex_code=code) for name, code in (('Red', '#aa0000'), ('Black', '#000000')))
        ProductImage.objects.create(product=product, image='products/red.webp', color=red, is_primary=True)
        ProductImage.objects.create(product=product, image='products/black.webp', color=black)
        variant = ProductVariant.objects.create(product=product, color=black, sku='SHOE-BLACK', price=100, stock=2)
        from orders.serializers import variant_image_url
        self.assertTrue(variant_image_url(variant, None).endswith('/products/black.webp'))
        self.assertIsNone(variant_image_url(None, None))
