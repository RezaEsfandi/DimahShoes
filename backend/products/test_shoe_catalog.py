from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Category, Color, Product, ProductImage, ProductVariant, Size


class ShoeCatalogTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        women = Category.objects.create(name='زنانه', slug='women')
        heels = Category.objects.create(name='پاشنه‌دار', slug='women-heels', parent=women)
        self.product = Product.objects.create(name='کفش یلدا', slug='yalda', category=heels, description='x',
                                              gender='women', base_price=100)
        self.s38, self.s41 = (Size.objects.create(name=n, order=int(n)) for n in ('38', '41'))
        self.black, self.white = (Color.objects.create(name=n, hex_code=h) for n, h in (('مشکی', '#000000'), ('سفید', '#ffffff')))
        self.add(self.s38, self.white, stock=0, sku='a')
        self.add(self.s41, self.black, stock=3, sku='b')
        self.sale = self.add(self.s38, self.black, stock=2, reserved_stock=2, sku='c', compare_at_price=200)

    def add(self, size, color, **values):
        return ProductVariant.objects.create(product=self.product, size=size, color=color, price=100, **values)

    def count(self, **params):
        return self.client.get('/api/v1/products/', params).data['count']

    def test_filters_must_match_one_and_the_same_pair(self):
        self.assertEqual(self.count(size='41', color='مشکی', in_stock='true'), 1)
        self.assertEqual(self.count(size='38'), 1)
        self.assertEqual(self.count(size='38', in_stock='true'), 0)
        self.assertEqual(self.count(size='41', color='سفید'), 0)
        self.assertEqual(self.count(size='41', on_sale='true'), 0)
        self.sale.reserved_stock = 0
        self.sale.save()
        self.assertEqual(self.count(size='38', on_sale='true', in_stock='true'), 1)

    def test_card_shows_the_size_run_with_what_is_left(self):
        card = self.client.get('/api/v1/products/').data['results'][0]
        self.assertEqual(card['sizes'], [{'name': '38', 'in_stock': False}, {'name': '41', 'in_stock': True}])
        self.assertEqual({c['name'] for c in card['colors']}, {'مشکی', 'سفید'})
        self.assertEqual(card['category']['parent']['slug'], 'women')

    def test_search_accepts_an_arabic_keyboard(self):
        self.product.name = 'کتانی توسکا'
        self.product.save()
        self.assertEqual(self.count(search='كتاني'), 1)

    def test_listing_does_not_query_per_product(self):
        def queries():
            from django.db import connection
            from django.test.utils import CaptureQueriesContext
            with CaptureQueriesContext(connection) as captured:
                self.client.get('/api/v1/products/')
            return len(captured)
        before = queries()
        for index in range(5):
            product = Product.objects.create(name=f'p{index}', slug=f'p{index}', category=self.product.category,
                                             description='x', base_price=1)
            ProductVariant.objects.create(product=product, size=self.s38, color=self.black, price=1, stock=1, sku=f'p{index}')
        self.assertLessEqual(queries(), before + 1)

    def test_malformed_ids_do_not_crash(self):
        self.assertEqual(self.client.get('/api/v1/variants/check_availability/', {'ids': 'x,,1;'}).status_code, 200)
        self.assertEqual(self.client.get('/api/v1/reviews/', {'product': 'x'}).status_code, 400)
        self.assertEqual(self.client.get('/api/v1/reviews/statistics/', {'product': 'x'}).status_code, 400)

    def test_staff_can_tie_a_picture_to_a_colour(self):
        self.client.force_authenticate(get_user_model().objects.create_superuser(
            mobile='09120000000', email='a@example.com', password='long-password'))
        image = ProductImage.objects.create(product=self.product, image='products/x.webp')
        response = self.client.patch(f'/api/v1/admin/media/{image.pk}/', {'color': self.black.pk}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get('/api/v1/products/yalda/').data['images'][0]['color'], self.black.pk)

    def test_new_category_borrows_a_shoe_picture_until_it_has_its_own(self):
        heels = self.product.category
        read = lambda: self.client.get('/api/v1/categories/').data['results'][0]['children'][0]
        self.assertIsNone(read()['image'])
        ProductImage.objects.create(product=self.product, image='products/yalda.webp', is_primary=True)
        self.assertTrue(read()['image'].endswith('/products/yalda.webp'))
        Product.objects.filter(pk=self.product.pk).update(is_active=False)
        self.assertIsNone(read()['image'])
        Category.objects.filter(pk=heels.pk).update(icon='categories/heels.webp', description='پاشنه')
        self.assertTrue(read()['image'].endswith('/categories/heels.webp'))
        self.assertEqual(read()['description'], 'پاشنه')
