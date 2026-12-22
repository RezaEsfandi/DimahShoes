from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Address
from orders.models import Cart, CartItem, Order
from products.models import Category, Color, Product, ProductVariant, Size


class GenericCatalogTests(TestCase):
    def setUp(self):
        self.staff = get_user_model().objects.create_superuser(mobile='09123456789', password='Test-password-98456')
        self.client = APIClient()
        self.client.force_authenticate(self.staff)
        self.category = Category.objects.create(name='Bags', slug='bags')

    def create_product(self, variants=None, **extra):
        return self.client.post('/api/v1/admin/products/', {
            'name': 'Everyday bag', 'slug': 'everyday-bag', 'category': self.category.pk,
            'description': 'A test bag', 'base_price': 500,
            'specifications': {'Material': 'Leather', 'Dimensions': '20 × 30 cm'},
            'variants': variants if variants is not None else [
                {'size': None, 'color': None, 'sku': 'BAG-1', 'price': 450, 'stock_quantity': 3}],
            **extra,
        }, format='json')

    def test_admin_creates_generic_product_without_child_fields_and_optional_options(self):
        response = self.create_product()
        self.assertEqual(response.status_code, 201, response.data)
        product = Product.objects.get(slug='everyday-bag')
        self.assertEqual((product.gender, product.age_group), ('', ''))
        self.assertEqual(product.specifications['Material'], 'Leather')
        variant = product.variants.get()
        self.assertTrue(variant.is_purchasable)
        self.assertIsNone(variant.size)
        self.assertIsNone(variant.color)
        self.client.force_authenticate(None)
        detail = self.client.get('/api/v1/products/everyday-bag/').data
        self.assertEqual(detail['specifications'], product.specifications)
        self.assertEqual(detail['variants'][0]['size'], None)
        self.assertEqual(detail['available_sizes'], [])
        for query in ('', '?in_stock=true', '?min_price=400&max_price=460'):
            result = self.client.get('/api/v1/products/' + query).data['results']
            self.assertEqual(len(result), 1, query)
            self.assertEqual(int(result[0]['price']), 450)
            self.assertEqual(result[0]['total_stock'], 3)

    def test_color_only_variant_is_filterable_and_inactive_color_is_unavailable(self):
        color = Color.objects.create(name='Black', hex_code='#000000')
        response = self.create_product([{'color': color.pk, 'sku': 'BLACK-1', 'price': 450,
                                         'stock_quantity': 2, 'compare_at_price': 600}])
        self.assertEqual(response.status_code, 201, response.data)
        self.client.force_authenticate(None)
        result = self.client.get('/api/v1/products/?color=Black&in_stock=true&on_sale=true').data['results']
        self.assertEqual(len(result), 1)
        detail = self.client.get('/api/v1/products/everyday-bag/').data
        self.assertEqual([c['name'] for c in detail['available_colors']], ['Black'])
        color.is_active = False
        color.save()
        self.assertEqual(self.client.get('/api/v1/products/?in_stock=true').data['results'], [])
        self.assertFalse(ProductVariant.objects.get().is_purchasable)

    def test_api_rejects_duplicate_optionless_combinations_without_partial_writes(self):
        response = self.create_product([
            {'sku': 'ONE', 'price': 100, 'stock_quantity': 1},
            {'sku': 'TWO', 'price': 200, 'stock_quantity': 1},
        ])
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Product.objects.count(), 0)

    def test_database_rejects_duplicate_nullable_combinations(self):
        product = Product.objects.create(name='Bag', slug='bag', category=self.category, base_price=100)
        size = Size.objects.create(name='Large')
        color = Color.objects.create(name='Tan', hex_code='#998866')
        for index, options in enumerate(({}, {'size': size}, {'color': color}, {'size': size, 'color': color})):
            ProductVariant.objects.create(product=product, sku=f'first-{index}', price=100, stock=2, **options)
            with self.assertRaises(IntegrityError), transaction.atomic():
                ProductVariant.objects.create(product=product, sku=f'duplicate-{index}', price=100, stock=2, **options)

    def test_optionless_variant_preserves_order_snapshot_and_reserves_stock(self):
        response = self.create_product()
        self.assertEqual(response.status_code, 201, response.data)
        variant = ProductVariant.objects.get()
        customer = get_user_model().objects.create_user(mobile='09120000001')
        self.client.force_authenticate(customer)
        address = Address.objects.create(user=customer, title='Home', full_name='Buyer', mobile=customer.mobile,
                    province='Tehran', city='Tehran', address='Test address', postal_code='1234567890')
        cart = Cart.objects.create(user=customer)
        CartItem.objects.create(cart=cart, variant=variant, quantity=2)
        response = self.client.post('/api/v1/orders/create_order/', {'address_id': address.pk}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        item = Order.objects.get(pk=response.data['id']).items.get()
        self.assertEqual((item.size_name, item.color_name, item.sku), ('', '', 'BAG-1'))
        variant.refresh_from_db()
        self.assertEqual(variant.reserved_stock, 2)

    def test_edit_retains_variant_identity_and_specifications(self):
        self.assertEqual(self.create_product().status_code, 201)
        product = Product.objects.get()
        variant = product.variants.get()
        response = self.client.patch(f'/api/v1/admin/products/{product.pk}/', {
            'specifications': {'Material': 'Canvas'},
            'variants': [{'id': variant.pk, 'sku': variant.sku, 'price': 500, 'stock_quantity': 0}],
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        variant.refresh_from_db()
        self.assertEqual(variant.stock, 0)
        self.assertEqual(product.variants.get().pk, variant.pk)
        product.refresh_from_db()
        self.assertEqual(product.specifications, {'Material': 'Canvas'})

    def test_invalid_specifications_are_rejected_before_product_creation(self):
        for value in ([], {'Material': {'nested': 'invalid'}}, {'': 'invalid'}, {'x': 'z' * 1001}):
            with self.subTest(value=type(value).__name__):
                response = self.create_product(specifications=value)
                self.assertEqual(response.status_code, 400)
                self.assertIn('specifications', response.data)
                self.assertFalse(Product.objects.exists())
