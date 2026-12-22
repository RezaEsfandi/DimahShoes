from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register('reviews', views.ReviewViewSet, basename='review')
router.register('admin/reviews', views.AdminReviewViewSet, basename='admin-review')

app_name = 'reviews'

urlpatterns = [
    path('', include(router.urls)),
]
