from django.db.models import Case, DecimalField, F, OuterRef, Q, Subquery, Value, When
from django.db.models.functions import Coalesce
from .models import Category, Product, ProductVariant


def public_category_ids():
    """Only categories whose complete ancestor chain is active are published."""
    categories = list(Category.objects.filter(is_active=True).values_list('pk', 'parent_id'))
    visible = {pk for pk, parent in categories if parent is None}
    while True:
        expanded = visible | {pk for pk, parent in categories if parent in visible}
        if expanded == visible:
            return visible
        visible = expanded


def public_products():
    return Product.objects.filter(is_active=True, category_id__in=public_category_ids()).filter(
        Q(brand__isnull=True) | Q(brand__is_active=True))


def active_options(prefix=''):
    return ((Q(**{prefix + 'size__isnull': True}) | Q(**{prefix + 'size__is_active': True})) &
            (Q(**{prefix + 'color__isnull': True}) | Q(**{prefix + 'color__is_active': True})))


def public_variants():
    return ProductVariant.objects.filter(active_options(), is_active=True,
                                         product_id__in=public_products().values('pk'))


def with_catalog_price(queryset, public=False):
    """Use the same cheapest purchasable variant for SQL sorting and card pricing."""
    variants = ProductVariant.objects.filter(product_id=OuterRef('pk'), is_active=True)
    if public:
        variants = variants.filter(active_options())
    variants = variants.annotate(
        availability_order=Case(When(stock__gt=F('reserved_stock'), then=Value(0)), default=Value(1))
    ).order_by('availability_order', 'price', 'pk')
    return queryset.annotate(min_price=Coalesce(Subquery(variants.values('price')[:1]), F('base_price'),
                                                output_field=DecimalField(max_digits=10, decimal_places=0)))
