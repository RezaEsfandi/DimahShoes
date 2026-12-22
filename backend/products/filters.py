from django_filters import rest_framework as filters
from django.db.models import Exists, F, OuterRef, Q, Sum
from django.db.models.functions import Coalesce
from .models import Category, Product, ProductVariant
from .queries import active_options


class CharInFilter(filters.BaseInFilter, filters.CharFilter):
    pass


class ProductFilter(filters.FilterSet):
    slug = filters.CharFilter(field_name='slug')
    min_price = filters.NumberFilter(field_name='min_price', lookup_expr='gte')
    max_price = filters.NumberFilter(field_name='min_price', lookup_expr='lte')
    category = CharInFilter(method='filter_category')
    category_id = filters.NumberFilter(field_name='category__id')
    brand = CharInFilter(field_name='brand__slug', lookup_expr='in')
    color = CharInFilter(method='combined')
    size = CharInFilter(method='combined')
    gender = filters.MultipleChoiceFilter(choices=Product.GENDER_CHOICES)
    age_group = filters.MultipleChoiceFilter(choices=Product.AGE_GROUP_CHOICES)
    in_stock = filters.BooleanFilter(method='combined')
    low_stock = filters.BooleanFilter(method='filter_low_stock')
    out_of_stock = filters.BooleanFilter(method='filter_out_of_stock')
    on_sale = filters.BooleanFilter(method='combined')

    def combined(self, queryset, name, value):
        return queryset  # Applied together in filter_queryset.

    def filter_queryset(self, queryset):
        """Size, colour, stock and sale must all hold for the *same* pair.

        "Size 38 in black, in stock" may not be satisfied by a black 41 plus a
        sold-out white 38.
        """
        queryset = super().filter_queryset(queryset)
        data = self.form.cleaned_data
        wanted = Q()
        if data.get('size'):
            wanted &= Q(size__name__in=data['size'])
        if data.get('color'):
            wanted &= Q(color__name__in=data['color'])
        if data.get('in_stock'):
            wanted &= Q(stock__gt=F('reserved_stock'), is_active=True)
        if data.get('on_sale'):
            wanted &= Q(stock__gt=F('reserved_stock'), is_active=True, compare_at_price__gt=F('price'))
        if not wanted:
            return queryset
        variants = ProductVariant.objects.filter(wanted, product_id=OuterRef('pk'))
        if not (self.request and '/admin/' in self.request.path):
            variants = variants.filter(active_options(), is_active=True)
        return queryset.filter(Exists(variants))

    def public_variant_filters(self):
        if self.request and '/admin/' in self.request.path:
            return Q()
        return Q(variants__is_active=True) & active_options('variants__')

    def filter_category(self, queryset, name, value):
        ids = set(Category.objects.filter(slug__in=value, is_active=True).values_list('id', flat=True))
        frontier = ids
        while frontier:
            frontier = set(Category.objects.filter(parent_id__in=frontier, is_active=True).values_list('id', flat=True)) - ids
            ids.update(frontier)
        return queryset.filter(category_id__in=ids).distinct()

    class Meta:
        model = Product
        fields = ['category', 'category_id', 'brand', 'color', 'size', 'gender', 'age_group', 'is_featured']
    

    def filter_low_stock(self, queryset, name, value):
        if value:
            # Products with total stock less than 10
            return queryset.annotate(
                total_stock=Coalesce(Sum(F('variants__stock') - F('variants__reserved_stock'),
                                        filter=self.public_variant_filters()), 0)
            ).filter(total_stock__lt=10, total_stock__gt=0).distinct()
        return queryset
    
    def filter_out_of_stock(self, queryset, name, value):
        if value:
            # Products with zero total stock
            return queryset.annotate(
                total_stock=Coalesce(Sum(F('variants__stock') - F('variants__reserved_stock'),
                                        filter=self.public_variant_filters()), 0)
            ).filter(total_stock=0).distinct()
        return queryset
