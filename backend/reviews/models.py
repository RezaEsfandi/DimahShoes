from django.db import models
from django.utils.translation import gettext_lazy as _
from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator


class Review(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reviews',
        verbose_name=_('user')
    )
    product = models.ForeignKey(
        'products.Product',
        on_delete=models.CASCADE,
        related_name='reviews',
        verbose_name=_('product')
    )
    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.SET_NULL,
        related_name='reviews',
        verbose_name=_('order'),
        null=True,
        blank=True
    )
    
    rating = models.IntegerField(
        _('rating'),
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    title = models.CharField(_('title'), max_length=255)
    comment = models.TextField(_('comment'))
    
    # Quality ratings
    quality_rating = models.IntegerField(
        _('quality rating'),
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        null=True,
        blank=True
    )
    value_rating = models.IntegerField(
        _('value rating'),
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        null=True,
        blank=True
    )
    
    is_verified_purchase = models.BooleanField(_('verified purchase'), default=False)
    is_approved = models.BooleanField(_('approved'), default=False)
    
    helpful_count = models.IntegerField(_('helpful count'), default=0)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('review')
        verbose_name_plural = _('reviews')
        db_table = 'reviews'
        ordering = ['-created_at']
        unique_together = [['user', 'product']]
        indexes = [
            models.Index(fields=['product', '-created_at']),
            models.Index(fields=['user', '-created_at']),
            models.Index(fields=['is_approved']),
        ]
    
    def __str__(self):
        return f"{self.user.display_name} - {self.product.name} - {self.rating}★"


class ReviewImage(models.Model):
    review = models.ForeignKey(
        Review,
        on_delete=models.CASCADE,
        related_name='images',
        verbose_name=_('review')
    )
    image = models.ImageField(_('image'), upload_to='reviews/')
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('review image')
        verbose_name_plural = _('review images')
        db_table = 'review_images'
    
    def __str__(self):
        return f"Image for review {self.review.id}"


class ReviewHelpful(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='review_helpfuls',
        verbose_name=_('user')
    )
    review = models.ForeignKey(
        Review,
        on_delete=models.CASCADE,
        related_name='helpfuls',
        verbose_name=_('review')
    )
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    
    class Meta:
        verbose_name = _('review helpful')
        verbose_name_plural = _('review helpfuls')
        db_table = 'review_helpfuls'
        unique_together = [['user', 'review']]
        indexes = [
            models.Index(fields=['review']),
        ]
    
    def __str__(self):
        return f"{self.user.display_name} found review {self.review.id} helpful"
