from rest_framework import serializers
from .models import Order, OrderItem, Cart, CartItem, Coupon, ShippingMethod
from products.serializers import ProductVariantSerializer
from products.models import ProductVariant


def order_payment_status(order):
    payments = list(order.payments.all())
    if any(payment.status == 'refunded' for payment in payments):
        return 'refunded'
    if any(payment.status == 'success' for payment in payments):
        return 'paid'
    if order.status == 'refunded':
        return 'refunded'
    if order.paid_at or order.status in {'paid', 'processing', 'shipped', 'delivered'}:
        return 'paid'
    if payments:
        return {'success': 'paid'}.get(payments[0].status, payments[0].status)
    return 'cancelled' if order.status == 'cancelled' else 'pending'


def variant_image_url(variant, request):
    """The picture of the colour that was bought, or the product's main picture."""
    if not variant:
        return None
    images = [image for image in variant.product.images.all() if image.image]
    if not images:
        return None
    image = min(images, key=lambda item: (item.color_id != variant.color_id, not item.is_primary, item.order, item.id))
    return request.build_absolute_uri(image.image.url) if request else image.image.url


class OrderItemSerializer(serializers.ModelSerializer):
    product_slug = serializers.CharField(source='variant.product.slug', read_only=True)
    product_id = serializers.IntegerField(source='variant.product.id', read_only=True)
    product_image = serializers.SerializerMethodField()
    variant_size = serializers.CharField(source='size_name', read_only=True)
    variant_color = serializers.CharField(source='color_name', read_only=True)
    
    class Meta:
        model = OrderItem
        fields = [
            'id', 'product_name', 'product_slug', 'product_id', 'product_image',
            'size_name', 'color_name', 'sku', 'price', 'quantity', 'subtotal',
            'variant_size', 'variant_color'
        ]
    
    def get_product_image(self, obj):
        return variant_image_url(obj.variant, self.context.get('request'))


class OrderListSerializer(serializers.ModelSerializer):
    items_count = serializers.SerializerMethodField()
    customer_name = serializers.CharField(source='user.full_name', read_only=True)
    customer_mobile = serializers.CharField(source='user.mobile', read_only=True)
    payment_status = serializers.SerializerMethodField()
    total_amount = serializers.DecimalField(source='total', max_digits=10, decimal_places=0, read_only=True)
    
    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'status', 'payment_status',
            'customer_name', 'customer_mobile', 'total', 'total_amount',
            'items_count', 'created_at', 'paid_at', 'shipping_address'
        ]
    
    def get_items_count(self, obj):
        return obj.items.count()
    
    def get_payment_status(self, obj):
        return order_payment_status(obj)


class OrderDetailSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    customer_name = serializers.CharField(source='user.full_name', read_only=True)
    customer_mobile = serializers.CharField(source='user.mobile', read_only=True)
    customer_email = serializers.EmailField(source='user.email', read_only=True, allow_null=True)
    payment_status = serializers.SerializerMethodField()
    payment_method = serializers.SerializerMethodField()
    
    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'status', 'payment_status', 'payment_method',
            'customer_name', 'customer_mobile', 'customer_email',
            'shipping_full_name', 'shipping_mobile', 'shipping_province', 
            'shipping_city', 'shipping_address', 'shipping_postal_code',
            'subtotal', 'shipping_cost', 'tax', 'discount', 'total', 'coupon', 'shipping_method', 
            'tracking_code', 'notes', 'items', 'created_at', 'updated_at', 
            'paid_at', 'delivered_at'
        ]
    
    def get_payment_status(self, obj):
        return order_payment_status(obj)

    def get_payment_method(self, obj):
        payment = next((item for item in obj.payments.all() if item.status in {'success', 'refunded'}), None)
        return {'gateway': payment.gateway, 'reference': payment.ref_id} if payment else None


class CouponSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        def value(key, default=None):
            return attrs.get(key, getattr(self.instance, key, default))
        if value('discount_type') == 'percentage' and value('discount_value', 0) > 100:
            raise serializers.ValidationError('Percentage discount cannot exceed 100.')
        if value('valid_from') and value('valid_until') and value('valid_until') <= value('valid_from'):
            raise serializers.ValidationError('Coupon end must be later than its start.')
        if value('min_purchase_amount', 0) < 0 or value('usage_limit_per_user', 1) < 1:
            raise serializers.ValidationError('Invalid minimum purchase or usage limit.')
        return attrs

    class Meta:
        model = Coupon
        fields = [
            'id', 'code', 'description', 'discount_type', 'discount_value',
            'min_purchase_amount', 'max_discount_amount', 'usage_limit',
            'usage_limit_per_user', 'usage_count', 'valid_from', 'valid_until',
            'is_active', 'created_at',
        ]
        read_only_fields = ['id', 'usage_count', 'created_at']


class AdminOrderUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ['id', 'tracking_code', 'notes']
        read_only_fields = ['id']

    def validate(self, attrs):
        if set(self.initial_data) - {'tracking_code', 'notes'}:
            raise serializers.ValidationError('Only tracking code and notes may be edited here. Use the order lifecycle actions for status changes.')
        return attrs


class CartQuantityUpdateSerializer(serializers.Serializer):
    item_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1)


class ShippingMethodSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        def value(key, default=None):
            return attrs.get(key, getattr(self.instance, key, default))
        if value('estimated_days_min', 1) < 1 or value('estimated_days_max', 3) < value('estimated_days_min', 1):
            raise serializers.ValidationError('Delivery estimate must be a positive increasing range.')
        threshold = value('free_shipping_threshold')
        if threshold is not None and threshold < 0:
            raise serializers.ValidationError('Free shipping threshold cannot be negative.')
        return attrs

    class Meta:
        model = ShippingMethod
        fields = [
            'id', 'name', 'description', 'base_cost', 'free_shipping_threshold',
            'estimated_days_min', 'estimated_days_max', 'is_active', 'display_order',
        ]


class CreateOrderSerializer(serializers.Serializer):
    address_id = serializers.IntegerField()
    notes = serializers.CharField(required=False, allow_blank=True)
    coupon_code = serializers.CharField(required=False, allow_blank=True, max_length=50)
    shipping_method_id = serializers.IntegerField(required=False, allow_null=True)


class CartItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='variant.product.name', read_only=True)
    product_slug = serializers.CharField(source='variant.product.slug', read_only=True)
    product_image = serializers.SerializerMethodField()
    variant = ProductVariantSerializer(read_only=True)
    variant_id = serializers.PrimaryKeyRelatedField(
        queryset=ProductVariant.objects.filter(is_active=True),
        source='variant',
        write_only=True
    )
    item_total = serializers.SerializerMethodField()

    def validate_variant_id(self, value):
        if not value.is_purchasable:
            raise serializers.ValidationError('This product option is unavailable.')
        return value
    
    class Meta:
        model = CartItem
        fields = ['id', 'variant', 'variant_id', 'product_name', 'product_slug', 'product_image', 'quantity', 'item_total', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']
    
    def get_item_total(self, obj):
        return obj.quantity * obj.variant.price

    def get_product_image(self, obj):
        return variant_image_url(obj.variant, self.context.get('request'))

    def validate_quantity(self, value):
        if value < 1:
            raise serializers.ValidationError('Quantity must be at least 1')
        return value


class CartSerializer(serializers.ModelSerializer):
    items = CartItemSerializer(many=True, read_only=True)
    total_items = serializers.IntegerField(read_only=True)
    total_price = serializers.DecimalField(max_digits=10, decimal_places=0, read_only=True)
    
    class Meta:
        model = Cart
        fields = ['id', 'items', 'total_items', 'total_price', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']
