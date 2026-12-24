from rest_framework import serializers
from .models import (
    Category, Brand, Product, ProductImage,
    Size, Color, ProductVariant, StockReservation, Wishlist
)
from .queries import public_products
import json
from django.db.models import Max
from django.utils.text import slugify


def validate_catalog_image(image):
    if image is None:
        return image
    if image.size > 10 * 1024 * 1024:
        raise serializers.ValidationError('Image must be at most 10 MB.')
    if getattr(image, 'image', None) and image.image.format not in {'JPEG', 'PNG', 'WEBP', 'GIF'}:
        raise serializers.ValidationError('Use a PNG, JPEG, WebP or GIF image.')
    return image


class TaxonomyWriteMixin:
    # Women and men can both have a "boots" category; the second gets "boots-2" as its address.
    number_repeated_slugs = False

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if not self.instance and not attrs.get('slug'):
            slug = base = slugify(attrs['name'], allow_unicode=True)[:50]
            taken = self.Meta.model.objects.filter(slug__startswith=base[:44]).values_list('slug', flat=True)
            number = 2
            while self.number_repeated_slugs and slug in taken:
                slug = f'{base[:44]}-{number}'
                number += 1
            if not slug or slug in taken:
                raise serializers.ValidationError({'slug': 'Choose a unique URL slug.'})
            attrs['slug'] = slug
        return attrs


class CategorySerializer(serializers.ModelSerializer):
    children = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    sizes = serializers.SerializerMethodField()
    
    class Meta:
        model = Category
        fields = [
            'id', 'name', 'slug', 'parent', 'icon', 'image', 'description',
            'is_active', 'order', 'sizes', 'children', 'created_at'
        ]
    
    def get_children(self, obj):
        children = [child for child in obj.children.all() if child.is_active]
        return CategorySerializer(children, many=True, context=self.context).data

    def get_sizes(self, obj):
        department = obj.parent if obj.parent_id else obj
        return [size.name for size in department.sizes.all() if size.is_active]

    def get_image(self, obj):
        """The picture set in the panel, or a shoe from the category, so a new one never looks empty."""
        picture = obj.icon
        if not picture:
            shoe = ProductImage.objects.filter(
                product__category=obj, product__in=public_products(),
            ).order_by('-is_primary', '-product__is_featured', 'order', 'id').first()
            picture = shoe.image if shoe else None
        if not picture:
            return None
        request = self.context.get('request')
        return request.build_absolute_uri(picture.url) if request else picture.url


class AdminCategorySerializer(TaxonomyWriteMixin, serializers.ModelSerializer):
    number_repeated_slugs = True
    validate_icon = staticmethod(validate_catalog_image)

    def validate_parent_id(self, value):
        node, visited = value, set()
        while node:
            if node.pk in visited or (self.instance and node.pk == self.instance.pk):
                raise serializers.ValidationError('A category cannot be its own ancestor.')
            visited.add(node.pk)
            node = node.parent
        return value

    parent = serializers.SerializerMethodField()
    parent_id = serializers.PrimaryKeyRelatedField(
        source='parent',
        queryset=Category.objects.all(),
        allow_null=True,
        required=False,
        write_only=True,
    )
    products_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            'id', 'name', 'slug', 'parent', 'parent_id', 'icon', 'description',
            'is_active', 'order', 'sizes', 'products_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {'slug': {'required': False}}

    def get_parent(self, obj):
        if not obj.parent:
            return None
        return {'id': obj.parent.id, 'name': obj.parent.name, 'slug': obj.parent.slug}

    def get_products_count(self, obj):
        return obj.products.count()


class BrandSerializer(serializers.ModelSerializer):
    class Meta:
        model = Brand
        fields = ['id', 'name', 'slug', 'logo', 'description', 'is_active']


class AdminBrandSerializer(TaxonomyWriteMixin, serializers.ModelSerializer):
    validate_logo = staticmethod(validate_catalog_image)

    products_count = serializers.SerializerMethodField()

    class Meta:
        model = Brand
        fields = [
            'id', 'name', 'slug', 'logo', 'description', 'is_active',
            'products_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'products_count', 'created_at', 'updated_at']
        extra_kwargs = {'slug': {'required': False}}

    def get_products_count(self, obj):
        return obj.products.count()


class ProductCategorySerializer(serializers.ModelSerializer):
    """Just enough for breadcrumbs; the full tree has its own endpoint."""
    parent = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'parent']

    def get_parent(self, obj):
        return {'id': obj.parent.id, 'name': obj.parent.name, 'slug': obj.parent.slug} if obj.parent_id else None


class ProductImageSerializer(serializers.ModelSerializer):
    validate_image = staticmethod(validate_catalog_image)

    class Meta:
        model = ProductImage
        fields = ['id', 'image', 'alt_text', 'order', 'is_primary', 'color']


class AdminProductImageSerializer(ProductImageSerializer):
    product_id = serializers.PrimaryKeyRelatedField(source='product', queryset=Product.objects.all())
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_slug = serializers.CharField(source='product.slug', read_only=True)

    class Meta(ProductImageSerializer.Meta):
        fields = ProductImageSerializer.Meta.fields + ['product_id', 'product_name', 'product_slug']

    def validate_product_id(self, value):
        if self.instance and value.pk != self.instance.product_id:
            raise serializers.ValidationError('An image cannot be transferred to another product.')
        return value


class SizeSerializer(serializers.ModelSerializer):
    order = serializers.IntegerField(required=False)

    def validate_name(self, value):
        return value.translate(str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'))

    def create(self, validated_data):
        if 'order' not in validated_data:
            # 37, 37.5, 38: numbers find their own place; words go to the end.
            try:
                validated_data['order'] = round(float(validated_data['name']) * 10)
            except (ValueError, OverflowError):
                validated_data['order'] = (Size.objects.aggregate(last=Max('order'))['last'] or 0) + 10
        return super().create(validated_data)

    class Meta:
        model = Size
        fields = ['id', 'name', 'order', 'is_active']


class ColorSerializer(serializers.ModelSerializer):
    hex_code = serializers.RegexField(r'^#[0-9a-fA-F]{6}$')

    class Meta:
        model = Color
        fields = ['id', 'name', 'hex_code', 'order', 'is_active']


class ProductVariantSerializer(serializers.ModelSerializer):
    size = SizeSerializer(read_only=True)
    color = ColorSerializer(read_only=True)
    available_stock = serializers.IntegerField(read_only=True)
    is_in_stock = serializers.SerializerMethodField()
    is_active = serializers.SerializerMethodField()

    def get_is_active(self, obj):
        request = self.context.get('request')
        if request and '/admin/' in request.path and request.user.is_staff:
            return obj.is_active
        return obj.is_purchasable

    def get_is_in_stock(self, obj):
        return self.get_is_active(obj) and obj.available_stock > 0
    
    class Meta:
        model = ProductVariant
        fields = [
            'id', 'size', 'color', 'sku', 'price', 'compare_at_price', 'stock',
            'available_stock', 'is_in_stock', 'is_active'
        ]


class ProductListSerializer(serializers.ModelSerializer):
    old_price = serializers.SerializerMethodField()
    discount = serializers.SerializerMethodField()
    category = ProductCategorySerializer(read_only=True)
    brand = BrandSerializer(read_only=True)
    sizes = serializers.SerializerMethodField()
    colors = serializers.SerializerMethodField()
    primary_image = serializers.SerializerMethodField()
    images = ProductImageSerializer(many=True, read_only=True)
    default_variant_id = serializers.SerializerMethodField()
    stock = serializers.SerializerMethodField()
    price = serializers.SerializerMethodField()
    min_price = serializers.SerializerMethodField()
    max_price = serializers.SerializerMethodField()
    total_stock = serializers.SerializerMethodField()
    variants_count = serializers.SerializerMethodField()
    
    class Meta:
        model = Product
        fields = [
            'id', 'name', 'slug', 'category', 'brand', 'short_description',
            'gender', 'age_group', 'base_price', 'primary_image', 'images', 'min_price', 'max_price',
            'meta_title', 'meta_description',
            'default_variant_id', 'stock', 'price', 'old_price', 'discount', 'sizes', 'colors',
            'is_featured', 'is_active', 'total_stock', 'variants_count',
            'views_count', 'sales_count', 'created_at'
        ]
    
    def get_primary_image(self, obj):
        images = list(obj.images.all())
        image = next((item for item in images if item.is_primary), images[0] if images else None)
        if image:
            return ProductImageSerializer(image, context=self.context).data
        return None
    
    def get_min_price(self, obj):
        return self.get_price(obj)

    def get_sizes(self, obj):
        """The size run printed on the product card: every size, and whether a pair is left."""
        run = {}
        for variant in self._active_variants(obj):
            if variant.size_id:
                size, in_stock = run.get(variant.size_id, (variant.size, False))
                run[variant.size_id] = (size, in_stock or variant.available_stock > 0)
        return [{'name': size.name, 'in_stock': in_stock}
                for size, in_stock in sorted(run.values(), key=lambda item: (item[0].order, item[0].name))]

    def get_colors(self, obj):
        seen = {v.color_id: v.color for v in self._active_variants(obj) if v.color_id}
        return [{'id': c.id, 'name': c.name, 'hex_code': c.hex_code}
                for c in sorted(seen.values(), key=lambda color: (color.order, color.name))]

    def get_max_price(self, obj):
        prices = [variant.price for variant in self._active_variants(obj)]
        return max(prices) if prices else obj.base_price

    def get_total_stock(self, obj):
        return sum(max(0, variant.stock - variant.reserved_stock) for variant in self._active_variants(obj))

    def get_variants_count(self, obj):
        return len(self._active_variants(obj))

    def _active_variants(self, obj):
        request = self.context.get('request')
        if request and '/admin/' in request.path and request.user.is_staff:
            return [v for v in obj.variants.all() if v.is_active]
        if not obj.is_publicly_available:
            return []
        return [v for v in obj.variants.all() if v.is_purchasable]


    def get_default_variant_id(self, obj):
        selected = self._default_variant(obj)
        return selected.id if selected else None

    def _default_variant(self, obj):
        variants = self._active_variants(obj)
        available = [v for v in variants if v.available_stock > 0]
        return min(available or variants, key=lambda v: (v.price, v.id), default=None)

    def get_old_price(self, obj):
        variant = self._default_variant(obj)
        return variant.compare_at_price if variant and variant.compare_at_price and variant.compare_at_price > variant.price else None

    def get_discount(self, obj):
        old_price = self.get_old_price(obj)
        return round((old_price - self.get_price(obj)) * 100 / old_price) if old_price else 0

    def get_stock(self, obj):
        return self.get_total_stock(obj)

    def get_price(self, obj):
        variant = self._default_variant(obj)
        return variant.price if variant else obj.base_price


class WishlistSerializer(serializers.ModelSerializer):
    product = ProductListSerializer(read_only=True)
    product_id = serializers.PrimaryKeyRelatedField(
        source='product',
        queryset=Product.objects.filter(is_active=True),
        write_only=True,
    )

    class Meta:
        model = Wishlist
        fields = ['id', 'product', 'product_id', 'created_at']
        read_only_fields = ['id', 'created_at']

    def create(self, validated_data):
        wishlist, _ = Wishlist.objects.get_or_create(
            user=self.context['request'].user,
            product=validated_data['product'],
        )
        return wishlist


class ProductDetailSerializer(serializers.ModelSerializer):
    category = ProductCategorySerializer(read_only=True)
    brand = BrandSerializer(read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    available_sizes = serializers.SerializerMethodField()
    available_colors = serializers.SerializerMethodField()
    
    class Meta:
        model = Product
        fields = [
            'id', 'name', 'slug', 'category', 'brand', 'description',
            'short_description', 'gender', 'age_group', 'base_price',
            'images', 'variants', 'available_sizes', 'available_colors',
            'is_featured', 'is_active', 'views_count', 'sales_count',
            'meta_title', 'meta_description', 'specifications', 'created_at', 'updated_at'
        ]
    
    def get_available_sizes(self, obj):
        from .queries import public_variants
        sizes = Size.objects.filter(
            is_active=True,
            variants__pk__in=public_variants().filter(product=obj).values('pk'),
        ).distinct()
        return SizeSerializer(sizes, many=True).data
    
    def get_available_colors(self, obj):
        from .queries import public_variants
        colors = Color.objects.filter(
            is_active=True,
            variants__pk__in=public_variants().filter(product=obj).values('pk'),
        ).distinct()
        return ColorSerializer(colors, many=True).data


from .admin_serializers import ProductAdminCreateSerializer


class StockReservationSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockReservation
        fields = ['id', 'variant', 'quantity', 'expires_at', 'created_at']
        read_only_fields = ['expires_at', 'created_at']
