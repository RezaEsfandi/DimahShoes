import io
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from orders.models import Order, OrderItem

from .models import Brand, Category, Color, Product, ProductImage, ProductVariant, Size


class CatalogControlTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = get_user_model().objects.create_superuser(mobile='09121234567', password='test-password')
        self.client.force_authenticate(self.admin)
        self.category = Category.objects.create(name='Shoes', slug='shoes')
        self.product = Product.objects.create(name='Shoe', slug='shoe', category=self.category,
                                              description='Shoe description', gender='unisex',
                                              age_group='toddler', base_price=100)

    def test_option_edits_roundtrip_and_public_lists_hide_disabled(self):
        color = self.client.post('/api/v1/colors/', {'name': 'Blue', 'hex_code': '#123456', 'order': 8}, format='json')
        size = self.client.post('/api/v1/sizes/', {'name': 'Small', 'order': 3}, format='json')
        for resource, pk in [('colors', color.data['id']), ('sizes', size.data['id'])]:
            result = self.client.patch(f'/api/v1/{resource}/{pk}/', {'name': 'Edited', 'is_active': False, 'order': 1}, format='json')
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.data.get('is_active'), False)
            self.assertEqual(result.data['order'], 1)
            self.assertEqual(self.client.get(f'/api/v1/{resource}/').data['count'], 1)
            self.client.force_authenticate(None)
            self.assertEqual(self.client.get(f'/api/v1/{resource}/').data['count'], 0)
            self.client.force_authenticate(self.admin)

    def test_invalid_hex_is_rejected(self):
        result = self.client.post('/api/v1/colors/', {'name': 'Invalid', 'hex_code': 'red'}, format='json')
        self.assertEqual(result.status_code, 400)

    def test_admin_product_search_finds_variant_sku(self):
        size = Size.objects.create(name='Search size')
        color = Color.objects.create(name='Search color', hex_code='#123456')
        ProductVariant.objects.create(product=self.product, size=size, color=color, sku='ADMIN-LOOKUP-42', price=100)
        result = self.client.get('/api/v1/admin/products/', {'search': 'ADMIN-LOOKUP-42'})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data['count'], 1)
        self.assertEqual(result.data['results'][0]['id'], self.product.pk)

    def test_taxonomy_generated_slug_conflicts_are_validation_errors(self):
        self.client.post('/api/v1/admin/brands/', {'name': 'Duplicate'}, format='json')
        result = self.client.post('/api/v1/admin/brands/', {'name': 'Duplicate'}, format='json')
        self.assertEqual(result.status_code, 400)
        self.assertIn('slug', result.data)

    def test_same_category_name_in_another_department_gets_its_own_address(self):
        slugs = [self.client.post('/api/v1/admin/categories/', {'name': 'Shoes'}, format='json').data['slug'] for _ in range(2)]
        self.assertEqual(slugs, ['shoes-2', 'shoes-3'])
        taken = self.client.post('/api/v1/admin/categories/', {'name': 'Other', 'slug': 'shoes'}, format='json')
        self.assertEqual(taken.status_code, 400)

    def test_department_and_everything_in_it_can_be_removed(self):
        men = Category.objects.create(name='Men', slug='men')
        boots, sandals = (Category.objects.create(name=n, slug=n, parent=men) for n in ('boots', 'sandals'))
        bought, unsold = (Product.objects.create(name=n, slug=n, category=c, base_price=1, is_featured=True) for n, c in (('dena', boots), ('kavir', sandals)))
        variant = ProductVariant.objects.create(product=bought, sku='dena-1', price=1, stock=1)
        order = Order.objects.create(user=self.admin, order_number='X1', subtotal=1, total=1)
        OrderItem.objects.create(order=order, variant=variant, product_name='dena', sku='dena-1', price=1, quantity=1)
        url = f'/api/v1/admin/categories/{men.pk}/removal/'
        self.assertEqual(self.client.get(url).data, {'subcategories': 2, 'products': 2, 'sold': 1})
        self.assertEqual(self.client.post(url, {}, format='json').status_code, 409)
        self.assertEqual(self.client.post(url, {'move_to': boots.pk}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'delete_products': True}, format='json').status_code, 204)
        self.assertFalse(Category.objects.filter(slug__in=['men', 'boots', 'sandals']).exists())
        self.assertFalse(Product.objects.filter(pk=unsold.pk).exists())
        bought.refresh_from_db()
        self.assertEqual((bought.category, bought.is_active, bought.is_featured), (None, False, False))
        self.assertEqual(order.items.get().variant, variant)
        # Archived shoes stay readable in the panel, invisible in the shop and unsellable.
        self.assertEqual(self.client.get(f'/api/v1/admin/products/{bought.pk}/').status_code, 200)
        Product.objects.filter(pk=bought.pk).update(is_active=True)
        self.assertEqual(self.client.get('/api/v1/products/dena/').status_code, 404)
        self.assertFalse(ProductVariant.objects.get(pk=variant.pk).is_purchasable)

    def test_gallery_is_stored_exactly_as_arranged(self):
        red = Color.objects.create(name='Red', hex_code='#ff0000')
        one, two, three, late = (ProductImage.objects.create(product=self.product, image=f'products/{n}.webp', order=0, is_primary=n == 1) for n in range(1, 5))
        other = ProductImage.objects.create(product=Product.objects.create(name='o', slug='o', category=self.category, base_price=1), image='products/o.webp')
        url = f'/api/v1/admin/products/{self.product.pk}/photos/'
        saved = self.client.post(url, {'photos': [{'id': three.pk, 'color': red.pk}, {'id': one.pk, 'color': None}], 'removed': [two.pk]}, format='json')
        self.assertEqual(saved.status_code, 200, saved.data)
        self.assertEqual([(row['id'], row['color'], row['is_primary']) for row in saved.data],
                         [(three.pk, red.pk, True), (one.pk, None, False), (late.pk, None, False)])
        shop = self.client.get('/api/v1/products/shoe/').data['images']
        self.assertEqual([row['id'] for row in shop], [three.pk, one.pk, late.pk])
        for bad in ({'photos': [{'id': other.pk}]}, {'photos': [{'id': one.pk}, {'id': one.pk}]}, {'photos': [{'id': one.pk, 'color': 9999}]},
                    {'photos': [{'id': one.pk}], 'removed': [one.pk]}, {'photos': 'x'}, {'photos': [], 'removed': ['1']}, {}):
            self.assertEqual(self.client.post(url, bad, format='json').status_code, 400, bad)
        # Asking to remove another product's photo changes nothing.
        self.client.post(url, {'photos': [{'id': one.pk}], 'removed': [other.pk]}, format='json')
        self.assertTrue(ProductImage.objects.filter(pk=other.pk).exists())
        self.client.force_authenticate(None)
        self.assertIn(self.client.post(url, {'photos': []}, format='json').status_code, (401, 403))

    def test_products_can_move_out_of_a_removed_category(self):
        old = Category.objects.create(name='Old', slug='old')
        shoe = Product.objects.create(name='s', slug='s', category=old, base_price=1)
        self.assertEqual(self.client.post(f'/api/v1/admin/categories/{old.pk}/removal/', {'move_to': self.category.pk}, format='json').status_code, 204)
        shoe.refresh_from_db()
        self.assertEqual(shoe.category, self.category)

    def test_department_sizes_reach_the_shop_in_order(self):
        made = [self.client.post('/api/v1/sizes/', {'name': name}, format='json').data for name in ('۴۲', '37', '37.5')]
        self.assertEqual([size['name'] for size in made], ['42', '37', '37.5'])
        child = Category.objects.create(name='Heels', slug='heels', parent=self.category)
        saved = self.client.patch(f'/api/v1/admin/categories/{self.category.pk}/', {'sizes': [size['id'] for size in made]}, format='json')
        self.assertEqual(saved.status_code, 200, saved.data)
        shop = self.client.get('/api/v1/categories/').data['results'][0]
        self.assertEqual(shop['sizes'], ['37', '37.5', '42'])
        self.assertEqual(shop['children'][0]['sizes'], shop['sizes'])
        self.client.patch(f"/api/v1/sizes/{made[1]['id']}/", {'is_active': False}, format='json')
        self.assertEqual(self.client.get(f'/api/v1/categories/{self.category.slug}/').data['sizes'], ['37.5', '42'])

    def test_reorder_stores_siblings_and_rejects_anything_else(self):
        first, second, child = (Category.objects.create(name=n, slug=n, parent=p)
                                for n, p in (('a', None), ('b', None), ('c', self.category)))
        url = '/api/v1/admin/categories/reorder/'
        order = [second.pk, self.category.pk, first.pk]
        self.assertEqual(self.client.post(url, {'ids': order}, format='json').status_code, 204)
        self.assertEqual(list(Category.objects.filter(parent=None).order_by('order').values_list('pk', flat=True)), order)
        for bad in ([first.pk, child.pk], [first.pk, first.pk], [999999], [], 'x', [True]):
            self.assertEqual(self.client.post(url, {'ids': bad}, format='json').status_code, 400, bad)
        self.client.force_authenticate(None)
        self.assertIn(self.client.post(url, {'ids': order}, format='json').status_code, (401, 403))

    def test_taxonomy_artwork_upload_has_a_size_limit(self):
        data = io.BytesIO()
        Image.new('RGB', (5, 5), 'red').save(data, format='PNG')
        oversized = data.getvalue() + b'0' * (10 * 1024 * 1024)
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            for resource, field in [('categories', 'icon'), ('brands', 'logo')]:
                result = self.client.post(f'/api/v1/admin/{resource}/', {'name': 'Artwork',
                    field: SimpleUploadedFile('image.png', oversized, content_type='image/png')}, format='multipart')
                self.assertEqual(result.status_code, 400, result.data)

    def test_catalog_slugs_and_product_metadata_are_editable(self):
        result = self.client.patch(f'/api/v1/admin/categories/{self.category.pk}/', {'slug': 'new-shoes', 'order': 9}, format='json')
        self.assertEqual(result.data['slug'], 'new-shoes')
        brand = self.client.post('/api/v1/admin/brands/', {'name': 'Brand', 'slug': 'custom-brand'}, format='json')
        self.assertEqual(brand.data['slug'], 'custom-brand')
        result = self.client.patch(f'/api/v1/admin/products/{self.product.pk}/', {
            'slug': 'new-shoe', 'meta_title': 'Search title', 'meta_description': 'Search description',
            'short_description': 'Short description', 'gender': 'girl', 'age_group': 'teen'}, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        public = self.client.get('/api/v1/products/new-shoe/')
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.data['meta_title'], 'Search title')
        self.assertEqual(public.data['meta_description'], 'Search description')

    def test_image_metadata_update_preserves_product_and_unique_primary(self):
        first = ProductImage.objects.create(product=self.product, image='products/a.png', is_primary=True)
        second = ProductImage.objects.create(product=self.product, image='products/b.png')
        result = self.client.patch(f'/api/v1/admin/media/{second.pk}/', {'alt_text': 'Side view', 'order': 3, 'is_primary': True,
                                                                        'product': self.product.pk + 100}, format='json')
        self.assertEqual(result.status_code, 200, result.data)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(first.is_primary)
        self.assertEqual(second.product_id, self.product.pk)
        self.assertEqual(second.alt_text, 'Side view')
        self.assertEqual(second.order, 3)

    def test_media_upload_validates_image_and_assigns_product(self):
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            data = io.BytesIO()
            Image.new('RGB', (5, 5), 'red').save(data, format='PNG')
            result = self.client.post('/api/v1/admin/media/', {'product_id': self.product.pk,
                'image': SimpleUploadedFile('image.png', data.getvalue(), content_type='image/png'),
                'alt_text': 'Front view', 'is_primary': True}, format='multipart')
            self.assertEqual(result.status_code, 201, result.data)
            self.assertEqual(self.product.images.get().alt_text, 'Front view')
            bad = self.client.post('/api/v1/admin/media/', {'product_id': self.product.pk,
                'image': SimpleUploadedFile('bad.svg', b'<svg/>', content_type='image/svg+xml')}, format='multipart')
            self.assertEqual(bad.status_code, 400)

    def test_referenced_category_tree_and_variant_pair_are_protected(self):
        child = Category.objects.create(name='Child', slug='child', parent=self.category)
        self.assertEqual(self.client.delete(f'/api/v1/admin/categories/{self.category.pk}/').status_code, 409)
        self.assertTrue(Category.objects.filter(pk=child.pk).exists())
        size = Size.objects.create(name='Small')
        other = Size.objects.create(name='Large')
        color = Color.objects.create(name='Blue', hex_code='#123456')
        variant = ProductVariant.objects.create(product=self.product, size=size, color=color, sku='SAFE', price=100, stock=5, reserved_stock=2)
        result = self.client.patch(f'/api/v1/admin/products/{self.product.pk}/', {'variants': [{'id': variant.pk,
            'size': other.pk, 'color': color.pk, 'sku': 'SAFE', 'price': 100, 'stock_quantity': 5}]}, format='json')
        self.assertEqual(result.status_code, 400)
        variant.refresh_from_db()
        self.assertEqual(variant.size_id, size.pk)
        self.assertEqual(variant.reserved_stock, 2)


class CatalogAvailabilityTests(TestCase):
    def setUp(self):
        from accounts.models import Address
        from orders.models import Cart, CartItem
        self.client = APIClient()
        self.user = get_user_model().objects.create_user(mobile='09127654321')
        self.client.force_authenticate(self.user)
        self.parent = Category.objects.create(name='Parent', slug='parent')
        self.category = Category.objects.create(name='Child', slug='child', parent=self.parent)
        self.brand = Brand.objects.create(name='Brand', slug='brand')
        self.product = Product.objects.create(name='Shoe', slug='shoe', category=self.category, brand=self.brand,
                                              description='Description', gender='unisex', age_group='toddler', base_price=100)
        self.size = Size.objects.create(name='Small')
        self.color = Color.objects.create(name='Blue', hex_code='#123456')
        self.variant = ProductVariant.objects.create(product=self.product, size=self.size, color=self.color,
                                                      sku='VISIBLE', price=50, stock=10)
        self.cart = Cart.objects.create(user=self.user)
        self.item = CartItem.objects.create(cart=self.cart, variant=self.variant, quantity=1)
        self.address = Address.objects.create(user=self.user, title='Home', full_name='Test', mobile=self.user.mobile,
            province='Tehran', city='Tehran', address='Address', postal_code='1234567890')

    def test_disabled_options_are_removed_from_public_variants_prices_and_quick_add(self):
        for option in [self.size, self.color]:
            option.is_active = False
            option.save()
            detail = self.client.get('/api/v1/products/shoe/').data
            self.assertEqual(detail['variants'], [])
            self.assertEqual(detail['available_sizes'], [])
            self.assertEqual(detail['available_colors'], [])
            listing = self.client.get('/api/v1/products/').data['results'][0]
            self.assertIsNone(listing['default_variant_id'])
            self.assertEqual(listing['stock'], 0)
            self.assertEqual(int(listing['price']), 100)
            for params in [{'in_stock': 'true'}, {'size': 'Small'}, {'color': 'Blue'}]:
                self.assertEqual(self.client.get('/api/v1/products/', params).data['count'], 0, params)
            self.assertEqual(self.client.get(f'/api/v1/variants/{self.variant.pk}/').status_code, 404)
            option.is_active = True
            option.save()

    def test_disabled_category_ancestor_brand_or_product_hides_public_product(self):
        for item in [self.parent, self.category, self.brand, self.product]:
            item.is_active = False
            item.save()
            self.assertEqual(self.client.get('/api/v1/products/').data['count'], 0)
            self.assertEqual(self.client.get('/api/v1/products/shoe/').status_code, 404)
            item.is_active = True
            item.save()

    def test_unavailable_catalog_records_block_cart_writes_and_new_checkout(self):
        from orders.models import Order
        for record in [self.size, self.color, self.parent, self.category, self.brand, self.product, self.variant]:
            record.is_active = False
            record.save()
            added = self.client.post('/api/v1/cart/', {'variant_id': self.variant.pk, 'quantity': 1}, format='json')
            self.assertEqual(added.status_code, 400, added.data)
            updated = self.client.patch('/api/v1/cart/update_item/', {'item_id': self.item.pk, 'quantity': 2}, format='json')
            self.assertEqual(updated.status_code, 400, updated.data)
            checkout = self.client.post('/api/v1/orders/create_order/', {'address_id': self.address.pk}, format='json')
            self.assertEqual(checkout.status_code, 400, checkout.data)
            self.assertEqual(Order.objects.count(), 0)
            self.variant.refresh_from_db()
            self.assertEqual(self.variant.reserved_stock, 0)
            record.is_active = True
            record.save()

    def test_deactivation_retains_pending_order_reservations_and_admin_visibility(self):
        from orders.models import OrderItem
        result = self.client.post('/api/v1/orders/create_order/', {'address_id': self.address.pk}, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        self.color.is_active = False
        self.color.save()
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.reserved_stock, 1)
        self.assertTrue(OrderItem.objects.filter(variant=self.variant).exists())
        self.user.is_staff = True
        self.user.save()
        detail = self.client.get(f'/api/v1/admin/products/{self.product.pk}/')
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data['variants'][0]['id'], self.variant.pk)

    def test_saved_wishlist_cannot_offer_quick_add_for_disabled_options(self):
        from .models import Wishlist
        Wishlist.objects.create(user=self.user, product=self.product)
        self.color.is_active = False
        self.color.save()
        product = self.client.get('/api/v1/wishlist/').data['results'][0]['product']
        self.assertIsNone(product['default_variant_id'])
        self.assertEqual(product['stock'], 0)
