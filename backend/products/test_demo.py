import tempfile
from io import StringIO

from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from orders.models import ShippingMethod
from .models import Category, Product


@override_settings(DEBUG=True)
class DemoSeedTest(TestCase):
    def test_seed_is_complete_and_keeps_edits_on_repeat(self):
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            call_command('seed_demo', stdout=StringIO())
            self.assertEqual(Product.objects.count(), 22)
            self.assertEqual(Category.objects.filter(parent=None).count(), 2)
            self.assertTrue(ShippingMethod.objects.filter(is_active=True).exists())
            for category in Category.objects.exclude(parent=None):
                self.assertTrue(category.products.exists(), category.slug)
            for product in Product.objects.all():
                self.assertTrue(product.variants.filter(stock__gt=0).exists(), product.slug)
                colors = set(product.variants.values_list('color_id', flat=True))
                self.assertEqual(set(product.images.values_list('color_id', flat=True)), colors)
            variant = Product.objects.first().variants.first()
            variant.stock = 77
            variant.save()
            call_command('seed_demo', stdout=StringIO())
            self.assertEqual(Product.objects.count(), 22)
            variant.refresh_from_db()
            self.assertEqual(variant.stock, 77)

    @override_settings(DEBUG=False)
    def test_demo_seed_refuses_production(self):
        with self.assertRaises(CommandError):
            call_command('seed_demo', stdout=StringIO())
        self.assertFalse(Product.objects.exists())
