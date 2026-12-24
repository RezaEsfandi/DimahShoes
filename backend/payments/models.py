from django.db import models
from django.utils.translation import gettext_lazy as _
from django.conf import settings
from django.core.validators import MinValueValidator


class Payment(models.Model):
    STATUS_CHOICES = [
        ('pending', _('Pending')),
        ('success', _('Success')),
        ('failed', _('Failed')),
        ('cancelled', _('Cancelled')),
        ('refunded', _('Refunded')),
    ]
    
    GATEWAY_CHOICES = [
        ('zarinpal', _('ZarinPal')),
        ('demo', _('Development simulation')),
        ('snapppay', _('SnappPay')),
        ('digipay', _('DigiPay')),
        ('torobpay', _('TorobPay')),
    ]
    
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='payments',
        verbose_name=_('user')
    )
    order = models.ForeignKey(
        'orders.Order',
        on_delete=models.PROTECT,
        related_name='payments',
        verbose_name=_('order')
    )
    
    amount = models.DecimalField(
        _('amount'),
        max_digits=10,
        decimal_places=0,
        validators=[MinValueValidator(0)]
    )
    gateway = models.CharField(_('gateway'), max_length=20, choices=GATEWAY_CHOICES)
    status = models.CharField(_('status'), max_length=20, choices=STATUS_CHOICES, default='pending')
    
    # Gateway specific fields
    authority = models.CharField(_('authority'), max_length=255, blank=True)
    ref_id = models.CharField(_('reference ID'), max_length=255, blank=True)
    tracking_code = models.CharField(_('tracking code'), max_length=255, blank=True)
    
    # Response data
    gateway_response = models.JSONField(_('gateway response'), blank=True, null=True)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    paid_at = models.DateTimeField(_('paid at'), null=True, blank=True)
    
    class Meta:
        verbose_name = _('payment')
        verbose_name_plural = _('payments')
        db_table = 'payments'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', '-created_at']),
            models.Index(fields=['order']),
            models.Index(fields=['authority']),
            models.Index(fields=['status']),
        ]
    
    def __str__(self):
        return f"Payment {self.id} - {self.order.order_number}"
