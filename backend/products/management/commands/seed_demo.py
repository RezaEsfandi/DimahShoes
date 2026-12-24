"""Local demonstration catalogue: 22 drawn shoes, two departments, real size runs.

Safe to repeat: anything edited in the admin panel afterwards is left alone.
"""
import json
import secrets
from datetime import timedelta
from pathlib import Path
from zlib import crc32

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from orders.models import Coupon, ShippingMethod
from products.models import Category, Color, Product, ProductImage, ProductVariant, Size

ROOT = Path(__file__).resolve().parents[2]
RUNS = {'women': range(37, 43), 'men': range(40, 47)}
VIEWS = [('side', 'نمای کناری'), ('pair', 'جفت کفش روی جعبه'), ('detail', 'جزئیات')]


def stock_for(slug, color, size, run):
    """Deterministic, uneven stock: the middle sizes are deep, the ends often gone."""
    roll = crc32(f'{slug}/{color}/{size}'.encode()) % 100
    edge = size in (run[0], run[-1])
    if roll < (45 if edge else 14):
        return 0
    return 1 + roll % (3 if edge else 8)


class Command(BaseCommand):
    help = 'Seed the local demonstration catalogue. Disabled when DEBUG=False.'

    def add_arguments(self, parser):
        parser.add_argument('--create-admin', action='store_true',
                            help='Create a local demo admin; its generated password is saved in .local.')

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError('Demonstration data can only be seeded with DEBUG=True.')
        catalog = json.loads((ROOT / 'demo_catalog.json').read_text(encoding='utf-8'))

        colors = {}
        for order, (name, code) in enumerate(catalog['colors'].items()):
            colors[name] = Color.objects.filter(name=name).first() or Color.objects.create(
                name=name, hex_code=code, order=order)
        sizes = {number: Size.objects.get_or_create(name=str(number), defaults={'order': number * 10})[0]
                 for number in range(37, 47)}
        categories = {}
        for order, parent in enumerate(catalog['categories']):
            top, created = Category.objects.get_or_create(slug=parent['slug'], defaults={'name': parent['name'], 'order': order})
            if created:
                top.sizes.set(sizes[number] for number in RUNS[parent['slug']])
            for child_order, (slug, name, line) in enumerate(parent['children']):
                categories[slug], created = Category.objects.get_or_create(
                    slug=slug, defaults={'name': name, 'parent': top, 'order': child_order, 'description': line})
                if created:
                    with (ROOT / 'demo_images' / f'category-{slug}.webp').open('rb') as handle:
                        categories[slug].icon.save(f'{slug}.webp', File(handle))

        for item in catalog['products']:
            department = item['category'].split('-')[0]
            product, created = Product.objects.get_or_create(slug=item['slug'], defaults={
                'name': item['name'], 'category': categories[item['category']], 'gender': department,
                'base_price': item['price'], 'short_description': item['short'], 'description': item['description'],
                'specifications': item['specs'], 'is_featured': item['featured'],
            })
            if not created:
                continue
            run = RUNS[department]
            for index, choice in enumerate(item['colors'], start=1):
                color = colors[choice['name']]
                ProductVariant.objects.bulk_create([
                    ProductVariant(product=product, size=sizes[number], color=color, price=item['price'],
                                   compare_at_price=item['was'], stock=stock_for(item['slug'], index, number, run),
                                   sku=f"{item['slug'].upper()}-{index}-{number}")
                    for number in run
                ])
                for view_order, (view, label) in enumerate(VIEWS):
                    source = ROOT / 'demo_images' / f"{item['slug']}-{index}-{view}.webp"
                    with source.open('rb') as handle:
                        ProductImage.objects.create(
                            product=product, color=color, order=(index - 1) * len(VIEWS) + view_order,
                            is_primary=index == 1 and view == 'side', image=File(handle, name=source.name),
                            alt_text=f"{item['name']}، رنگ {choice['name']}، {label}")

        if not ShippingMethod.objects.filter(is_active=True).exists():
            ShippingMethod.objects.create(name='پست پیشتاز', base_cost=95000, free_shipping_threshold=5000000,
                                          estimated_days_min=2, estimated_days_max=5, display_order=0,
                                          description='هزینه و زمان نمونه است و از پنل مدیریت تغییر می‌کند.')
        now = timezone.now()
        Coupon.objects.get_or_create(code='DEMO10', defaults={
            'description': '۱۰ درصد تخفیف نمونه', 'discount_type': 'percentage', 'discount_value': 10,
            'valid_from': now, 'valid_until': now + timedelta(days=365), 'usage_limit_per_user': 100,
        })
        if options['create_admin']:
            self.create_admin()
        self.stdout.write(self.style.SUCCESS(
            f"{len(catalog['products'])} demo shoes are ready. Existing edits and stock were preserved."))

    def create_admin(self):
        users = get_user_model().objects
        if users.filter(email='demo-admin@example.test').exists():
            return
        if users.filter(mobile='09999999999').exists():
            raise CommandError('Demo admin mobile already exists; no account was changed.')
        password = secrets.token_urlsafe(18)
        users.create_superuser(mobile='09999999999', email='demo-admin@example.test', password=password,
                               full_name='مدیر نمایشی')
        path = settings.BASE_DIR.parent / '.local' / 'demo-access.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.touch(mode=0o600, exist_ok=True)
        path.write_text(json.dumps({'email': 'demo-admin@example.test', 'password': password}, indent=2), encoding='utf-8')
        self.stdout.write('Demo admin access saved in .local/demo-access.json')
