from django.contrib import admin
from .models import Order, OrderItem, Cart, CartItem


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ('product_name', 'size_name', 'color_name', 'sku', 'price', 'quantity', 'subtotal')


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ('order_number', 'user', 'status', 'total', 'created_at', 'paid_at')
    list_filter = ('status', 'created_at', 'paid_at')
    search_fields = ('order_number', 'user__mobile', 'shipping_mobile')
    readonly_fields = ('order_number', 'created_at', 'updated_at', 'paid_at', 'delivered_at')
    inlines = [OrderItemInline]
    
    fieldsets = (
        ('Order Info', {
            'fields': ('order_number', 'user', 'status', 'notes')
        }),
        ('Shipping Info', {
            'fields': (
                'shipping_full_name', 'shipping_mobile', 'shipping_province',
                'shipping_city', 'shipping_address', 'shipping_postal_code', 'tracking_code'
            )
        }),
        ('Pricing', {
            'fields': ('subtotal', 'shipping_cost', 'tax', 'discount', 'total')
        }),
        ('Dates', {
            'fields': ('created_at', 'updated_at', 'paid_at', 'delivered_at')
        }),
    )


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ('order', 'product_name', 'size_name', 'color_name', 'quantity', 'price', 'subtotal')
    list_filter = ('created_at',)
    search_fields = ('order__order_number', 'product_name', 'sku')
    readonly_fields = ('product_name', 'size_name', 'color_name', 'sku', 'price', 'quantity', 'subtotal', 'created_at')


class CartItemInline(admin.TabularInline):
    model = CartItem
    extra = 0


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'session_key', 'total_items', 'total_price', 'created_at', 'updated_at')
    list_filter = ('created_at', 'updated_at')
    search_fields = ('user__mobile', 'session_key')
    readonly_fields = ('created_at', 'updated_at')
    inlines = [CartItemInline]


@admin.register(CartItem)
class CartItemAdmin(admin.ModelAdmin):
    list_display = ('cart', 'variant', 'quantity', 'created_at', 'updated_at')
    list_filter = ('created_at', 'updated_at')
    search_fields = ('cart__user__mobile', 'variant__sku')
    readonly_fields = ('created_at', 'updated_at')
