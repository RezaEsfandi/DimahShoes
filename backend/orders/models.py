from django.db import models
from django.utils.translation import gettext_lazy as _
from django.core.validators import MinValueValidator
from django.conf import settings
from django.utils import timezone


class Order(models.Model):
    STATUS_CHOICES = [
        ('pending', _('Pending Payment')),
        ('paid', _('Paid')),
        ('processing', _('Processing')),
        ('shipped', _('Shipped')),
        ('delivered', _('Delivered')),
        ('cancelled', _('Cancelled')),
        ('refunded', _('Refunded')),
    ]
    
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='orders',
        verbose_name=_('user')
    )
    order_number = models.CharField(_('order number'), max_length=50, unique=True)
    status = models.CharField(_('status'), max_length=20, choices=STATUS_CHOICES, default='pending')
    
    # Shipping info
    shipping_full_name = models.CharField(_('full name'), max_length=255)
    shipping_mobile = models.CharField(_('mobile'), max_length=11)
    shipping_province = models.CharField(_('province'), max_length=100)
    shipping_city = models.CharField(_('city'), max_length=100)
    shipping_address = models.TextField(_('address'))
    shipping_postal_code = models.CharField(_('postal code'), max_length=10)
    
    # Pricing
    subtotal = models.DecimalField(
        _('subtotal'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    shipping_cost = models.DecimalField(
        _('shipping cost'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)],
        default=0
    )
    tax = models.DecimalField(
        _('tax'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)],
        default=0
    )
    coupon = models.ForeignKey(
        'Coupon',
        on_delete=models.SET_NULL,
        related_name='orders',
        null=True,
        blank=True,
    )
    shipping_method = models.ForeignKey(
        'ShippingMethod',
        on_delete=models.SET_NULL,
        related_name='orders',
        null=True,
        blank=True,
    )

    discount = models.DecimalField(
        _('discount'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)],
        default=0
    )
    total = models.DecimalField(
        _('total'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    
    # Tracking
    tracking_code = models.CharField(_('tracking code'), max_length=100, blank=True)
    notes = models.TextField(_('notes'), blank=True)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    paid_at = models.DateTimeField(_('paid at'), null=True, blank=True)
    delivered_at = models.DateTimeField(_('delivered at'), null=True, blank=True)
    
    class Meta:
        verbose_name = _('order')
        verbose_name_plural = _('orders')
        db_table = 'orders'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', '-created_at']),
            models.Index(fields=['order_number']),
            models.Index(fields=['status']),
        ]
    
    def __str__(self):
        return f"Order {self.order_number}"
    
    def calculate_total(self):
        self.total = self.subtotal + self.shipping_cost + self.tax - self.discount
        return self.total


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='items',
        verbose_name=_('order')
    )
    variant = models.ForeignKey(
        'products.ProductVariant',
        on_delete=models.PROTECT,
        related_name='order_items',
        verbose_name=_('variant')
    )
    
    product_name = models.CharField(_('product name'), max_length=255)
    size_name = models.CharField(_('size'), max_length=50)
    color_name = models.CharField(_('color'), max_length=50)
    sku = models.CharField(_('SKU'), max_length=100)
    
    price = models.DecimalField(
        _('price'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    quantity = models.IntegerField(_('quantity'), validators=[MinValueValidator(1)])
    subtotal = models.DecimalField(
        _('subtotal'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('order item')
        verbose_name_plural = _('order items')
        db_table = 'order_items'
        indexes = [
            models.Index(fields=['order']),
        ]
    
    def __str__(self):
        return f"{self.product_name} x{self.quantity}"
    
    def save(self, *args, **kwargs):
        self.subtotal = self.price * self.quantity
        super().save(*args, **kwargs)


class Cart(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='carts',
        verbose_name=_('user'),
        null=True,
        blank=True
    )
    session_key = models.CharField(_('session key'), max_length=255, null=True, blank=True)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('cart')
        verbose_name_plural = _('carts')
        db_table = 'carts'
        indexes = [
            models.Index(fields=['user']),
            models.Index(fields=['session_key']),
        ]
    
    def __str__(self):
        if self.user:
            return f"Cart for {self.user.mobile}"
        return f"Cart {self.id}"
    
    @property
    def total_items(self):
        return sum(item.quantity for item in self.items.all())
    
    @property
    def total_price(self):
        return sum(item.quantity * item.variant.price for item in self.items.all())


class CartItem(models.Model):
    cart = models.ForeignKey(
        Cart,
        on_delete=models.CASCADE,
        related_name='items',
        verbose_name=_('cart')
    )
    variant = models.ForeignKey(
        'products.ProductVariant',
        on_delete=models.CASCADE,
        related_name='cart_items',
        verbose_name=_('variant')
    )
    quantity = models.IntegerField(_('quantity'), validators=[MinValueValidator(1)], default=1)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('cart item')
        verbose_name_plural = _('cart items')
        db_table = 'cart_items'
        unique_together = [['cart', 'variant']]
        indexes = [
            models.Index(fields=['cart']),
        ]
    
    def __str__(self):
        return f"{self.variant} x{self.quantity}"


class Coupon(models.Model):
    DISCOUNT_TYPES = [
        ('percentage', _('Percentage')),
        ('fixed', _('Fixed Amount')),
    ]

    code = models.CharField(max_length=50, unique=True, db_index=True)
    description = models.TextField(blank=True)
    discount_type = models.CharField(max_length=20, choices=DISCOUNT_TYPES)
    discount_value = models.DecimalField(max_digits=10, decimal_places=0, validators=[MinValueValidator(0)])
    min_purchase_amount = models.DecimalField(max_digits=10, decimal_places=0, default=0)
    max_discount_amount = models.DecimalField(max_digits=10, decimal_places=0, null=True, blank=True)
    usage_limit = models.PositiveIntegerField(null=True, blank=True)
    usage_limit_per_user = models.PositiveIntegerField(default=1)
    usage_count = models.PositiveIntegerField(default=0)
    valid_from = models.DateTimeField()
    valid_until = models.DateTimeField()
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'coupons'
        ordering = ['-created_at']
        indexes = [models.Index(fields=['code', 'is_active'])]

    def __str__(self):
        return self.code

    def is_valid(self, now=None):
        now = now or timezone.now()
        return (
            self.is_active
            and self.valid_from <= now <= self.valid_until
            and (self.usage_limit is None or self.usage_count < self.usage_limit)
        )

    def calculate_discount(self, subtotal):
        if subtotal < self.min_purchase_amount:
            return 0
        if self.discount_type == 'percentage':
            discount = subtotal * self.discount_value / 100
        else:
            discount = self.discount_value
        if self.max_discount_amount is not None:
            discount = min(discount, self.max_discount_amount)
        return min(discount, subtotal)


class ShippingMethod(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    base_cost = models.DecimalField(max_digits=10, decimal_places=0, validators=[MinValueValidator(0)])
    free_shipping_threshold = models.DecimalField(max_digits=10, decimal_places=0, null=True, blank=True)
    estimated_days_min = models.PositiveIntegerField(default=1)
    estimated_days_max = models.PositiveIntegerField(default=3)
    is_active = models.BooleanField(default=True)
    display_order = models.IntegerField(default=0)

    class Meta:
        db_table = 'shipping_methods'
        ordering = ['display_order', 'base_cost']

    def __str__(self):
        return self.name

    def calculate_cost(self, subtotal):
        if self.free_shipping_threshold is not None and subtotal >= self.free_shipping_threshold:
            return 0
        return self.base_cost
