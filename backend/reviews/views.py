from rest_framework import viewsets, status, permissions, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Avg, Count, Q
from .models import Review, ReviewHelpful
from .serializers import (
    CreateReviewSerializer, PublicReviewSerializer, ReviewSerializer, ReviewStatisticsSerializer
)
from orders.models import Order, OrderItem
from products.models import Product


class ReviewViewSet(viewsets.ModelViewSet):
    """
    CRUD operations for reviews
    """
    serializer_class = PublicReviewSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    
    def get_queryset(self):
        queryset = Review.objects.select_related(
            'user', 'product'
        ).prefetch_related('images')

        if self.action in ['retrieve', 'update', 'partial_update', 'destroy'] and self.request.user.is_authenticated:
            queryset = queryset.filter(
                Q(is_approved=True) | Q(user=self.request.user)
            )
        else:
            queryset = queryset.filter(is_approved=True)
        
        for parameter in ('product', 'rating'):
            value = self.request.query_params.get(parameter)
            if value:
                if not value.isdecimal():
                    raise serializers.ValidationError({parameter: 'Expected a number.'})
                queryset = queryset.filter(**{f'{parameter}_id' if parameter == 'product' else parameter: int(value)})

        return queryset
    
    def get_serializer_class(self):
        if self.action == 'create':
            return CreateReviewSerializer
        return PublicReviewSerializer
    
    def perform_create(self, serializer):
        product = serializer.validated_data['product']
        
        # Check if user has already reviewed this product
        if Review.objects.filter(user=self.request.user, product=product).exists():
            raise serializers.ValidationError('You have already reviewed this product')
        
        # Check if user has purchased this product
        has_purchased = OrderItem.objects.filter(
            order__user=self.request.user,
            order__status='delivered',
            variant__product=product
        ).exists()
        
        serializer.save(
            user=self.request.user,
            is_verified_purchase=has_purchased
        )
    
    def update(self, request, *args, **kwargs):
        review = self.get_object()
        if review.user != request.user:
            return Response(
                {'error': 'You can only edit your own reviews'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        # Edited text goes back to moderation; approval covered the old text only.
        serializer.save(is_approved=False)

    def destroy(self, request, *args, **kwargs):
        review = self.get_object()
        
        # Only allow users to delete their own reviews
        if review.user != request.user:
            return Response(
                {'error': 'You can only delete your own reviews'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        return super().destroy(request, *args, **kwargs)
    
    @action(detail=True, methods=['post'])
    def mark_helpful(self, request, pk=None):
        """Mark review as helpful"""
        review = self.get_object()
        
        if not request.user.is_authenticated:
            return Response(
                {'error': 'Authentication required'},
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        with transaction.atomic():
            helpful, created = ReviewHelpful.objects.get_or_create(user=request.user, review=review)
            if not created:
                helpful.delete()
            Review.objects.filter(pk=review.pk).update(
                helpful_count=ReviewHelpful.objects.filter(review=review).count())
        return Response({'message': 'Marked as helpful' if created else 'Removed helpful mark'})

    @action(detail=False, methods=['get'])
    def statistics(self, request):
        """Get review statistics for a product"""
        product_id = request.query_params.get('product')
        
        if not product_id or not product_id.isdecimal():
            return Response(
                {'error': 'product parameter is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        reviews = Review.objects.filter(product_id=product_id, is_approved=True)
        
        # Calculate statistics
        stats = reviews.aggregate(
            average_rating=Avg('rating'),
            total_reviews=Count('id')
        )
        
        # Rating distribution
        rating_distribution = {}
        for i in range(1, 6):
            count = reviews.filter(rating=i).count()
            rating_distribution[str(i)] = count
        
        data = {
            'average_rating': round(stats['average_rating'] or 0, 1),
            'total_reviews': stats['total_reviews'],
            'rating_distribution': rating_distribution
        }
        
        serializer = ReviewStatisticsSerializer(data)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def my_reviews(self, request):
        """Get current user's reviews"""
        if not request.user.is_authenticated:
            return Response(
                {'error': 'Authentication required'},
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        reviews = Review.objects.filter(user=request.user).select_related(
            'product'
        ).prefetch_related('images')
        
        serializer = self.get_serializer(reviews, many=True)
        return Response(serializer.data)


class AdminReviewViewSet(viewsets.ModelViewSet):
    queryset = Review.objects.select_related('user', 'product').prefetch_related('images')
    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAdminUser]
    http_method_names = ['get', 'post', 'patch', 'delete', 'head', 'options']

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        review = self.get_object()
        review.is_approved = True
        review.save(update_fields=['is_approved', 'updated_at'])
        return Response(self.get_serializer(review).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        review = self.get_object()
        review.is_approved = False
        review.save(update_fields=['is_approved', 'updated_at'])
        return Response(self.get_serializer(review).data)
