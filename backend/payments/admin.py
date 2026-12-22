from django.contrib import admin
from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'order', 'amount', 'gateway', 'status', 'ref_id', 'created_at', 'paid_at')
    list_filter = ('status', 'gateway', 'created_at', 'paid_at')
    search_fields = ('user__mobile', 'order__order_number', 'authority', 'ref_id', 'tracking_code')
    readonly_fields = ('created_at', 'updated_at', 'paid_at', 'gateway_response')
    
    fieldsets = (
        ('Payment Info', {
            'fields': ('user', 'order', 'amount', 'gateway', 'status')
        }),
        ('Gateway Data', {
            'fields': ('authority', 'ref_id', 'tracking_code', 'gateway_response')
        }),
        ('Dates', {
            'fields': ('created_at', 'updated_at', 'paid_at')
        }),
    )
