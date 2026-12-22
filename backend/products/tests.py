from django.test import TestCase
from .models import Category, Brand, Product, Size, Color, ProductVariant


class ProductModelTest(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name='تی‌شرت', slug='t-shirt')
        self.brand = Brand.objects.create(name='برند تست', slug='test-brand')

    def test_create_product(self):
        product = Product.objects.create(
            name='تی‌شرت آبی',
            slug='blue-tshirt',
            category=self.category,
            brand=self.brand,
            description='توضیحات محصول',
            gender='boy',
            age_group='toddler',
            base_price=100000
        )
        self.assertEqual(product.name, 'تی‌شرت آبی')
        self.assertTrue(product.is_active)

    def test_product_variant(self):
        product = Product.objects.create(
            name='تی‌شرت',
            slug='tshirt',
            category=self.category,
            gender='boy',
            age_group='toddler',
            base_price=100000
        )
        size = Size.objects.create(name='L', order=1)
        color = Color.objects.create(name='آبی', hex_code='#0000FF')
        
        variant = ProductVariant.objects.create(
            product=product,
            size=size,
            color=color,
            sku='TEST-L-BLUE',
            price=120000,
            stock=10
        )
        
        self.assertEqual(variant.available_stock, 10)
        self.assertTrue(variant.is_in_stock)


from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

User = get_user_model()


class ProductApiAlignmentTest(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name='Shoes', slug='shoes')
        self.brand = Brand.objects.create(name='Brand', slug='brand')
        self.size = Size.objects.create(name='30')
        self.color = Color.objects.create(name='Black', hex_code='#000000')
        self.product = Product.objects.create(
            name='Black Shoes',
            slug='black-shoes',
            category=self.category,
            brand=self.brand,
            description='Test',
            gender='unisex',
            age_group='grade_school',
            base_price=150000,
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            size=self.size,
            color=self.color,
            sku='SHOE-30-BLK',
            price=175000,
            stock=5,
            reserved_stock=2,
        )
        self.client = APIClient()

    def test_storefront_filters_use_slugs_color_and_size(self):
        response = self.client.get('/api/v1/products/', {
            'category': 'shoes',
            'brand': 'brand',
            'color': 'Black',
            'size': '30',
            'in_stock': 'true',
            'ordering': 'min_price',
        })

        self.assertEqual(response.status_code, 200)
        data = response.data['results'][0]
        self.assertEqual(data['id'], self.product.id)
        self.assertEqual(data['total_stock'], 3)
        self.assertEqual(data['variants_count'], 1)
        self.assertEqual(int(data['min_price']), 175000)

    def test_requested_page_size_preserves_next_page_navigation(self):
        Product.objects.create(name='Second', slug='second', category=self.category, description='Test',
                               gender='unisex', age_group='toddler', base_price=100000)
        response = self.client.get('/api/v1/products/', {'page_size': 1})
        self.assertEqual(response.data['count'], 2)
        self.assertEqual(len(response.data['results']), 1)
        self.assertIsNotNone(response.data['next'])

    def test_category_cannot_be_made_its_own_descendant(self):
        child = Category.objects.create(name='Child', slug='child', parent=self.category)
        admin = User.objects.create_superuser(mobile='09120000013', password='test-password')
        self.client.force_authenticate(admin)
        response = self.client.patch(f'/api/v1/admin/categories/{self.category.pk}/', {'parent_id': child.pk}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_admin_category_crud_requires_admin(self):
        unauthorized = self.client.post(
            '/api/v1/admin/categories/',
            {'name': 'New Category', 'description': '', 'is_active': True},
            format='json',
        )
        self.assertIn(unauthorized.status_code, [401, 403])

        admin = User.objects.create_superuser(
            mobile='09123334444',
            email='admin-products@example.com',
            password='safe-password',
        )
        self.client.force_authenticate(admin)

        created = self.client.post(
            '/api/v1/admin/categories/',
            {'name': 'New Category', 'description': '', 'is_active': True},
            format='json',
        )
        self.assertEqual(created.status_code, 201)
        self.assertIn('products_count', created.data)

        updated = self.client.patch(
            f"/api/v1/admin/categories/{created.data['id']}/",
            {'is_active': False},
            format='json',
        )
        self.assertEqual(updated.status_code, 200)
        self.assertFalse(updated.data['is_active'])

    def test_card_price_matches_cheapest_available_default_variant(self):
        other_size = Size.objects.create(name='31')
        cheaper = ProductVariant.objects.create(product=self.product, size=other_size, color=self.color,
                                                sku='CHEAPER', price=125000, stock=3)
        data = self.client.get('/api/v1/products/').data['results'][0]
        self.assertEqual(data['default_variant_id'], cheaper.id)
        self.assertEqual(int(data['price']), 125000)
        cheaper.reserved_stock = 3
        cheaper.save()
        data = self.client.get('/api/v1/products/').data['results'][0]
        self.assertEqual(data['default_variant_id'], self.variant.id)
        self.assertEqual(int(data['price']), 175000)

    def test_price_filter_and_sort_use_available_active_variants(self):
        other_size = Size.objects.create(name='31')
        ProductVariant.objects.create(product=self.product, size=other_size, color=self.color,
                                      sku='SOLD-OUT-CHEAP', price=100000, stock=0)
        data = self.client.get('/api/v1/products/', {'min_price': 150000, 'max_price': 180000}).data
        self.assertEqual(data['count'], 1)
        self.assertEqual(int(data['results'][0]['min_price']), 175000)
        data = self.client.get('/api/v1/products/', {'max_price': 120000}).data
        self.assertEqual(data['count'], 0)

    def test_parent_category_includes_descendant_products(self):
        child = Category.objects.create(name='Child', slug='child', parent=self.category)
        self.product.category = child
        self.product.save()
        response = self.client.get('/api/v1/products/', {'category': 'shoes'})
        self.assertEqual(response.data['count'], 1)

    def test_admin_variant_edit_preserves_cart_identity_and_reservation(self):
        import json
        from orders.models import Cart, CartItem
        admin = User.objects.create_superuser(mobile='09120000001', password='test-password')
        self.client.force_authenticate(admin)
        cart = Cart.objects.create(user=admin)
        item = CartItem.objects.create(cart=cart, variant=self.variant, quantity=1)
        response = self.client.patch(f'/api/v1/admin/products/{self.product.id}/', {
            'variants': json.dumps([{'id': self.variant.id, 'size': self.size.id, 'color': self.color.id,
                                    'sku': self.variant.sku, 'price': 185000, 'stock_quantity': 5}])
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(CartItem.objects.filter(id=item.id, variant_id=self.variant.id).exists())
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 2)
        self.assertEqual(int(self.variant.price), 185000)

    def test_invalid_variant_does_not_partially_update_product(self):
        import json
        admin = User.objects.create_superuser(mobile='09120000002', password='test-password')
        self.client.force_authenticate(admin)
        response = self.client.patch(f'/api/v1/admin/products/{self.product.id}/', {
            'name': 'Must not persist',
            'variants': json.dumps([{'size': self.size.id, 'color': self.color.id,
                                    'sku': 'BAD', 'price': -1, 'stock_quantity': 1}])
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.name, 'Black Shoes')

    def test_special_offers_exclude_regular_and_inactive_variants(self):
        response = self.client.get('/api/v1/products/', {'on_sale': 'true'})
        self.assertEqual(response.data['count'], 0)
        self.variant.compare_at_price = 200000
        self.variant.save()
        data = self.client.get('/api/v1/products/', {'on_sale': 'true'}).data
        self.assertEqual(data['count'], 1)
        self.assertEqual(int(data['results'][0]['old_price']), 200000)
        self.variant.is_active = False
        self.variant.save()
        self.assertEqual(self.client.get('/api/v1/products/', {'on_sale': 'true'}).data['count'], 0)

    def test_admin_multipart_upload_creates_image_and_variant(self):
        import io, json, tempfile
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        admin = User.objects.create_superuser(mobile='09120000008', password='test-password')
        self.client.force_authenticate(admin)
        data = io.BytesIO()
        Image.new('RGB', (5, 5), 'red').save(data, format='PNG')
        with tempfile.TemporaryDirectory() as media:
            with override_settings(MEDIA_ROOT=media):
                response = self.client.post('/api/v1/admin/products/', {
                    'name': 'Uploaded Product', 'category': self.category.pk, 'base_price': 120000, 'is_active': 'true',
                    'description': 'New product', 'image_count': '1',
                    'image_0': SimpleUploadedFile('sample.png', data.getvalue(), content_type='image/png'),
                    'variants': json.dumps([{'size': self.size.pk, 'color': self.color.pk, 'sku': 'UPLOAD-1',
                                            'price': 120000, 'stock_quantity': 0}])
                }, format='multipart')
                self.assertEqual(response.status_code, 201, response.data)
                product = Product.objects.get(pk=response.data['id'])
                self.assertEqual(product.images.count(), 1)
                self.assertEqual(product.variants.count(), 1)
                listing = self.client.get('/api/v1/products/', {'slug': product.slug})
                self.assertTrue(listing.data['results'][0]['primary_image']['image'].startswith('http://testserver/media/'))

    def test_deleting_referenced_color_returns_actionable_conflict(self):
        admin = User.objects.create_superuser(mobile='09120000009', password='test-password')
        self.client.force_authenticate(admin)
        self.client.raise_request_exception = False
        response = self.client.delete(f'/api/v1/colors/{self.color.pk}/')
        self.assertEqual(response.status_code, 409)

    def test_replacing_existing_option_pair_is_rejected_without_server_error(self):
        import json
        admin = User.objects.create_superuser(mobile='09120000010', password='test-password')
        self.client.force_authenticate(admin)
        self.client.raise_request_exception = False
        response = self.client.patch(f'/api/v1/admin/products/{self.product.pk}/', {'variants': json.dumps([
            {'size': self.size.pk, 'color': self.color.pk, 'sku': 'REPLACEMENT', 'price': 120000, 'stock_quantity': 3}
        ])}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertTrue(ProductVariant.objects.filter(pk=self.variant.pk).exists())


class WishlistAndBrandApiTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(mobile='09129999999')
        self.category = Category.objects.create(name='Wishlist Cat', slug='wishlist-cat')
        self.product = Product.objects.create(
            name='Wishlist Product',
            slug='wishlist-product',
            category=self.category,
            description='Test',
            gender='unisex',
            age_group='toddler',
            base_price=100000,
        )
        size = Size.objects.create(name='Wish Size')
        color = Color.objects.create(name='Wish Color', hex_code='#111111')
        self.variant = ProductVariant.objects.create(
            product=self.product,
            size=size,
            color=color,
            sku='WISH-SKU',
            price=100000,
            stock=2,
        )

    def test_wishlist_persists_and_deduplicates(self):
        self.client.force_authenticate(self.user)
        first = self.client.post('/api/v1/wishlist/', {'product_id': self.product.id}, format='json')
        second = self.client.post('/api/v1/wishlist/', {'product_id': self.product.id}, format='json')
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)

        listing = self.client.get('/api/v1/wishlist/')
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data['count'], 1)
        item = listing.data['results'][0]
        self.assertEqual(item['product']['default_variant_id'], self.variant.id)

    def test_admin_brand_crud_requires_admin(self):
        denied = self.client.post('/api/v1/admin/brands/', {'name': 'New Brand'}, format='json')
        self.assertIn(denied.status_code, [401, 403])

        admin = User.objects.create_superuser(
            mobile='09121112222',
            email='admin-brand@example.com',
            password='safe-password',
        )
        self.client.force_authenticate(admin)
        created = self.client.post('/api/v1/admin/brands/', {'name': 'New Brand'}, format='json')
        self.assertEqual(created.status_code, 201)
        self.assertIn('products_count', created.data)

    def test_only_staff_can_create_variant_options(self):
        denied = self.client.post('/api/v1/colors/', {'name': 'Purple', 'hex_code': '#aa00aa'})
        self.assertIn(denied.status_code, [401, 403])
        admin = User.objects.create_superuser(mobile='09120000006', password='test-password')
        self.client.force_authenticate(admin)
        response = self.client.post('/api/v1/colors/', {'name': 'Purple', 'hex_code': '#aa00aa'})
        self.assertEqual(response.status_code, 201)
        response = self.client.post('/api/v1/sizes/', {'name': '6Y', 'order': 6})
        self.assertEqual(response.status_code, 201)
