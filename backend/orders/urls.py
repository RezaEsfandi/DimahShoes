from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register('orders', views.OrderViewSet, basename='order')
router.register('admin/orders', views.AdminOrderViewSet, basename='admin-order')
router.register('cart', views.CartViewSet, basename='cart')
router.register('coupons', views.CouponViewSet, basename='coupon')
router.register('shipping-methods', views.ShippingMethodViewSet, basename='shipping-method')
router.register('admin/coupons', views.AdminCouponViewSet, basename='admin-coupon')
router.register('admin/shipping-methods', views.AdminShippingMethodViewSet, basename='admin-shipping-method')

app_name = 'orders'

urlpatterns = [
    path('', include(router.urls)),
]
