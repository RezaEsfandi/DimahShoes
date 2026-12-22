"""Validated atomic catalog writes. Existing variant IDs must survive edits."""
import json

from django.db import transaction
from django.utils.text import slugify
from django.utils.crypto import get_random_string
from rest_framework import serializers

from .models import Brand, Category, Color, Product, ProductImage, ProductVariant, Size


class VariantInputSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False, min_value=1)
    size = serializers.PrimaryKeyRelatedField(queryset=Size.objects.all(), allow_null=True, required=False, default=None)
    color = serializers.PrimaryKeyRelatedField(queryset=Color.objects.all(), allow_null=True, required=False, default=None)
    sku = serializers.CharField(max_length=100)
    price = serializers.DecimalField(max_digits=10, decimal_places=0, min_value=1)
    compare_at_price = serializers.DecimalField(max_digits=10, decimal_places=0, min_value=0,
                                                required=False, allow_null=True, default=None)
    stock_quantity = serializers.IntegerField(min_value=0, source='stock')
    is_active = serializers.BooleanField(required=False, default=True)

    def validate(self, attrs):
        if attrs.get('compare_at_price') is not None and attrs['compare_at_price'] <= attrs['price']:
            raise serializers.ValidationError('Reference price must exceed the selling price.')
        return attrs


class ProductAdminCreateSerializer(serializers.ModelSerializer):
    variants = serializers.JSONField(required=False, write_only=True)
    image_count = serializers.IntegerField(required=False, min_value=0, max_value=20, write_only=True)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all())
    brand = serializers.PrimaryKeyRelatedField(queryset=Brand.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Product
        fields = ['id', 'slug', 'name', 'category', 'brand', 'description', 'short_description',
                  'gender', 'age_group', 'base_price', 'is_featured', 'is_active', 'variants', 'image_count',
                  'meta_title', 'meta_description', 'specifications']
        read_only_fields = ['id']
        extra_kwargs = {'gender': {'required': False}, 'age_group': {'required': False}, 'slug': {'required': False}}

    def validate_variants(self, value):
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except (ValueError, TypeError):
                raise serializers.ValidationError('Invalid variants JSON.')
        if not isinstance(value, list):
            raise serializers.ValidationError('Expected a list of variants.')
        parser = VariantInputSerializer(data=value, many=True)
        parser.is_valid(raise_exception=True)
        variants = parser.validated_data
        seen_pairs, seen_skus, seen_ids = set(), set(), set()
        existing = {v.id: v for v in self.instance.variants.all()} if self.instance else {}
        for variant in variants:
            variant_id = variant.get('id')
            if variant_id and (variant_id not in existing or variant_id in seen_ids):
                raise serializers.ValidationError('Unknown or repeated variant ID.')
            pair = (variant['size'].pk if variant['size'] else None, variant['color'].pk if variant['color'] else None)
            if pair in seen_pairs or variant['sku'] in seen_skus:
                raise serializers.ValidationError('Variant sizes/colors and SKUs must be unique.')
            duplicate = ProductVariant.objects.filter(sku=variant['sku'])
            if variant_id:
                duplicate = duplicate.exclude(pk=variant_id)
                original = existing[variant_id]
                if original.reserved_stock > variant['stock']:
                    raise serializers.ValidationError('Stock cannot be lower than reserved stock.')
                if pair != (original.size_id, original.color_id):
                    raise serializers.ValidationError('Create a new variant to change an existing size/color.')
            if duplicate.exists():
                raise serializers.ValidationError('SKU is already in use.')
            if not variant_id and self.instance and self.instance.variants.filter(size_id=pair[0], color_id=pair[1]).exists():
                raise serializers.ValidationError('This size/color already exists. Edit or reactivate its original variant.')
            seen_pairs.add(pair)
            seen_skus.add(variant['sku'])
            seen_ids.add(variant_id)
        return variants

    def validate_specifications(self, value):
        if not isinstance(value, dict) or len(value) > 32:
            raise serializers.ValidationError('Enter at most 32 named text specifications.')
        for key, item in value.items():
            if not isinstance(key, str) or not key.strip() or len(key) > 120 or not isinstance(item, str) or len(item) > 1000:
                raise serializers.ValidationError('Each specification needs a name (up to 120 characters) and text value (up to 1000 characters).')
        return value

    def validate(self, attrs):
        request = self.context.get('request')
        images = []
        for index in range(attrs.get('image_count', 0)):
            upload = request.FILES.get(f'image_{index}') if request else None
            if upload is None:
                raise serializers.ValidationError({'image_count': 'An image upload is missing.'})
            from .serializers import ProductImageSerializer
            image = serializers.ImageField(max_length=255).run_validation(upload)
            images.append(ProductImageSerializer().validate_image(image))
        self.uploads = images
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        variants = validated_data.pop('variants', [])
        validated_data.pop('image_count', None)
        slug = validated_data.pop('slug', None) or slugify(validated_data['name'], allow_unicode=True) or get_random_string(12)
        candidate = slug
        while Product.objects.filter(slug=candidate).exists():
            candidate = f'{slug[:40]}-{get_random_string(6)}'
        product = Product.objects.create(slug=candidate, **validated_data)
        self._save_variants(product, variants)
        self._save_images(product)
        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        instance = Product.objects.select_for_update().get(pk=instance.pk)
        variants = validated_data.pop('variants', None)
        validated_data.pop('image_count', None)
        if variants is not None:
            self._save_variants(instance, variants)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        self._save_images(instance)
        return instance

    def _save_variants(self, product, variants):
        existing = {v.id: v for v in product.variants.select_for_update()}
        retained = []
        for values in variants:
            values = dict(values)
            variant_id = values.pop('id', None)
            if variant_id:
                variant = existing[variant_id]
                if values['stock'] < variant.reserved_stock:
                    raise serializers.ValidationError({'variants': 'Stock changed; reload before saving.'})
                for key, value in values.items():
                    setattr(variant, key, value)
                variant.save()
            else:
                variant = ProductVariant.objects.create(product=product, **values)
            retained.append(variant.pk)
        # Deactivate omitted variants: historical orders and carts retain valid references.
        product.variants.exclude(pk__in=retained).update(is_active=False)

    def _save_images(self, product):
        count = product.images.count()
        for index, upload in enumerate(self.uploads):
            ProductImage.objects.create(product=product, image=upload, order=count + index,
                                        is_primary=(count == 0 and index == 0))
