from django.db import models
from django.utils.translation import gettext_lazy as _
from django.core.validators import MinValueValidator, MaxValueValidator
from django.utils.text import slugify
from django.conf import settings


class Category(models.Model):
    name = models.CharField(_('name'), max_length=100)
    slug = models.SlugField(_('slug'), unique=True, allow_unicode=True)
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        related_name='children',
        null=True,
        blank=True,
        verbose_name=_('parent category')
    )
    icon = models.ImageField(_('icon'), upload_to='categories/', blank=True, null=True)
    description = models.TextField(_('description'), blank=True)
    is_active = models.BooleanField(_('active'), default=True)
    order = models.IntegerField(_('order'), default=0)
    # Set on departments (women, men...). The shop's size rulers show exactly these.
    sizes = models.ManyToManyField('Size', blank=True, related_name='departments', verbose_name=_('sizes'))
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('category')
        verbose_name_plural = _('categories')
        db_table = 'categories'
        ordering = ['order', 'name']
        indexes = [
            models.Index(fields=['slug']),
            models.Index(fields=['parent', 'is_active']),
        ]
    
    def __str__(self):
        return self.name
    
    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name, allow_unicode=True)
        super().save(*args, **kwargs)


class Brand(models.Model):
    name = models.CharField(_('name'), max_length=100)
    slug = models.SlugField(_('slug'), unique=True, allow_unicode=True)
    logo = models.ImageField(_('logo'), upload_to='brands/', blank=True, null=True)
    description = models.TextField(_('description'), blank=True)
    is_active = models.BooleanField(_('active'), default=True)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('brand')
        verbose_name_plural = _('brands')
        db_table = 'brands'
        ordering = ['name']
        indexes = [
            models.Index(fields=['slug']),
        ]
    
    def __str__(self):
        return self.name
    
    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name, allow_unicode=True)
        super().save(*args, **kwargs)


class Product(models.Model):
    GENDER_CHOICES = [
        ('women', _('Women')),
        ('men', _('Men')),
        ('boy', _('Boy')),
        ('girl', _('Girl')),
        ('unisex', _('Unisex')),
    ]
    
    AGE_GROUP_CHOICES = [
        ('newborn', _('Newborn (0-3 months)')),
        ('infant', _('Infant (3-12 months)')),
        ('toddler', _('Toddler (1-3 years)')),
        ('preschool', _('Preschool (3-5 years)')),
        ('grade_school', _('Grade School (5-12 years)')),
        ('teen', _('Teen (12+ years)')),
    ]
    
    name = models.CharField(_('name'), max_length=255)
    slug = models.SlugField(_('slug'), unique=True, allow_unicode=True)
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='products',
        verbose_name=_('category'),
        null=True,  # Only for shoes archived when their category was deleted; they are never public.
        blank=True
    )
    brand = models.ForeignKey(
        Brand,
        on_delete=models.PROTECT,
        related_name='products',
        verbose_name=_('brand'),
        null=True,
        blank=True
    )
    
    description = models.TextField(_('description'))
    short_description = models.TextField(_('short description'), max_length=500, blank=True)
    
    gender = models.CharField(_('gender'), max_length=10, choices=GENDER_CHOICES, blank=True, default='')
    age_group = models.CharField(_('age group'), max_length=20, choices=AGE_GROUP_CHOICES, blank=True, default='')
    specifications = models.JSONField(_('specifications'), default=dict, blank=True)
    
    base_price = models.DecimalField(
        _('base price'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    
    is_active = models.BooleanField(_('active'), default=True)
    is_featured = models.BooleanField(_('featured'), default=False)
    
    views_count = models.IntegerField(_('views count'), default=0)
    sales_count = models.IntegerField(_('sales count'), default=0)
    
    meta_title = models.CharField(_('meta title'), max_length=255, blank=True)
    meta_description = models.TextField(_('meta description'), blank=True)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('product')
        verbose_name_plural = _('products')
        db_table = 'products'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['slug']),
            models.Index(fields=['category', 'is_active']),
            models.Index(fields=['brand', 'is_active']),
            models.Index(fields=['-created_at']),
            models.Index(fields=['-sales_count']),
            models.Index(fields=['is_featured', 'is_active']),
        ]
    
    def __str__(self):
        return self.name

    @property
    def is_publicly_available(self):
        if not self.is_active or not self.category_id or (self.brand_id and not self.brand.is_active):
            return False
        category, visited = self.category, set()
        while category:
            if not category.is_active or category.pk in visited:
                return False
            visited.add(category.pk)
            category = category.parent
        return True
    
    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name, allow_unicode=True)
        super().save(*args, **kwargs)


class ProductImage(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='images',
        verbose_name=_('product')
    )
    image = models.ImageField(_('image'), upload_to='products/')
    alt_text = models.CharField(_('alt text'), max_length=255, blank=True)
    # When set, the gallery only shows this picture for the matching colour.
    color = models.ForeignKey('Color', on_delete=models.SET_NULL, null=True, blank=True,
                              related_name='images', verbose_name=_('color'))
    order = models.IntegerField(_('order'), default=0)
    is_primary = models.BooleanField(_('primary image'), default=False)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('product image')
        verbose_name_plural = _('product images')
        db_table = 'product_images'
        ordering = ['order']
        indexes = [
            models.Index(fields=['product', 'order']),
        ]
    
    def __str__(self):
        return f"{self.product.name} - Image {self.order}"
    
    def save(self, *args, **kwargs):
        if self.is_primary:
            ProductImage.objects.filter(product=self.product, is_primary=True).update(is_primary=False)
        super().save(*args, **kwargs)


class Size(models.Model):
    name = models.CharField(_('name'), max_length=50, unique=True)
    order = models.IntegerField(_('order'), default=0)
    is_active = models.BooleanField(_('active'), default=True)
    
    class Meta:
        verbose_name = _('size')
        verbose_name_plural = _('sizes')
        db_table = 'sizes'
        ordering = ['order']
    
    def __str__(self):
        return self.name


class Color(models.Model):
    name = models.CharField(_('name'), max_length=50)
    hex_code = models.CharField(_('hex code'), max_length=7)
    order = models.IntegerField(_('order'), default=0)
    is_active = models.BooleanField(_('active'), default=True)
    
    class Meta:
        verbose_name = _('color')
        verbose_name_plural = _('colors')
        db_table = 'colors'
        ordering = ['order', 'name']
    
    def __str__(self):
        return self.name


class ProductVariant(models.Model):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='variants',
        verbose_name=_('product')
    )
    size = models.ForeignKey(
        Size,
        on_delete=models.PROTECT,
        related_name='variants',
        null=True,
        blank=True,
        verbose_name=_('size')
    )
    color = models.ForeignKey(
        Color,
        on_delete=models.PROTECT,
        related_name='variants',
        null=True,
        blank=True,
        verbose_name=_('color')
    )
    
    sku = models.CharField(_('SKU'), max_length=100, unique=True)
    compare_at_price = models.DecimalField(max_digits=10, decimal_places=0, null=True, blank=True,
                                           validators=[MinValueValidator(0)])
    price = models.DecimalField(
        _('price'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    stock = models.IntegerField(
        _('stock'),
        default=0,
        validators=[MinValueValidator(0)]
    )
    reserved_stock = models.IntegerField(
        _('reserved stock'),
        default=0,
        validators=[MinValueValidator(0)]
    )
    
    is_active = models.BooleanField(_('active'), default=True)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('product variant')
        verbose_name_plural = _('product variants')
        db_table = 'product_variants'
        unique_together = [['product', 'size', 'color']]
        constraints = [
            models.UniqueConstraint(fields=['product'], condition=models.Q(size__isnull=True, color__isnull=True), name='unique_variant_no_options'),
            models.UniqueConstraint(fields=['product', 'color'], condition=models.Q(size__isnull=True, color__isnull=False), name='unique_variant_color_only'),
            models.UniqueConstraint(fields=['product', 'size'], condition=models.Q(size__isnull=False, color__isnull=True), name='unique_variant_size_only'),
        ]
        indexes = [
            models.Index(fields=['sku']),
            models.Index(fields=['product', 'is_active']),
        ]
    
    def __str__(self):
        return ' - '.join(filter(None, [self.product.name, self.size.name if self.size_id else '', self.color.name if self.color_id else '']))
    
    @property
    def is_purchasable(self):
        return self.is_active and (not self.size_id or self.size.is_active) and (not self.color_id or self.color.is_active) and self.product.is_publicly_available

    @property
    def available_stock(self):
        return max(0, self.stock - self.reserved_stock)
    
    @property
    def is_in_stock(self):
        return self.available_stock > 0


class StockReservation(models.Model):
    variant = models.ForeignKey(
        ProductVariant,
        on_delete=models.CASCADE,
        related_name='reservations',
        verbose_name=_('variant')
    )
    quantity = models.IntegerField(_('quantity'), validators=[MinValueValidator(1)])
    session_key = models.CharField(_('session key'), max_length=255)
    expires_at = models.DateTimeField(_('expires at'))
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('stock reservation')
        verbose_name_plural = _('stock reservations')
        db_table = 'stock_reservations'
        indexes = [
            models.Index(fields=['variant', 'expires_at']),
            models.Index(fields=['session_key']),
        ]
    
    def __str__(self):
        return f"{self.variant} - {self.quantity}"


class Wishlist(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='wishlist_items',
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='wishlisted_by',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'wishlist'
        ordering = ['-created_at']
        unique_together = [['user', 'product']]
        indexes = [models.Index(fields=['user', '-created_at'])]

    def __str__(self):
        return f"{self.user_id} - {self.product_id}"
