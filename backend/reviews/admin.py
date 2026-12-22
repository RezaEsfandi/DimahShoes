from django.contrib import admin
from .models import Review, ReviewImage, ReviewHelpful


class ReviewImageInline(admin.TabularInline):
    model = ReviewImage
    extra = 0


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ('user', 'product', 'rating', 'title', 'is_verified_purchase', 'is_approved', 'helpful_count', 'created_at')
    list_filter = ('rating', 'is_verified_purchase', 'is_approved', 'created_at')
    search_fields = ('user__mobile', 'product__name', 'title', 'comment')
    readonly_fields = ('created_at', 'updated_at', 'helpful_count')
    inlines = [ReviewImageInline]
    
    fieldsets = (
        ('Review Info', {
            'fields': ('user', 'product', 'order', 'rating', 'title', 'comment')
        }),
        ('Quality Ratings', {
            'fields': ('quality_rating', 'value_rating')
        }),
        ('Status', {
            'fields': ('is_verified_purchase', 'is_approved', 'helpful_count')
        }),
        ('Dates', {
            'fields': ('created_at', 'updated_at')
        }),
    )


@admin.register(ReviewImage)
class ReviewImageAdmin(admin.ModelAdmin):
    list_display = ('review', 'image', 'created_at')
    list_filter = ('created_at',)
    search_fields = ('review__user__mobile', 'review__product__name')


@admin.register(ReviewHelpful)
class ReviewHelpfulAdmin(admin.ModelAdmin):
    list_display = ('user', 'review', 'created_at')
    list_filter = ('created_at',)
    search_fields = ('user__mobile', 'review__product__name')
