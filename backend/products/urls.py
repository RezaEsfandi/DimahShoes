from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register('categories', views.CategoryViewSet, basename='category')
router.register('admin/categories', views.AdminCategoryViewSet, basename='admin-category')
router.register('brands', views.BrandViewSet, basename='brand')
router.register('admin/brands', views.AdminBrandViewSet, basename='admin-brand')
router.register('admin/media', views.AdminMediaViewSet, basename='admin-media')
router.register('wishlist', views.WishlistViewSet, basename='wishlist')
router.register('products', views.ProductViewSet, basename='product')
router.register('admin/products', views.ProductAdminViewSet, basename='admin-product')
router.register('variants', views.ProductVariantViewSet, basename='variant')
router.register('sizes', views.SizeViewSet, basename='size')
router.register('colors', views.ColorViewSet, basename='color')

app_name = 'products'

urlpatterns = [
    path('', include(router.urls)),
]
