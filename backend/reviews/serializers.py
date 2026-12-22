from rest_framework import serializers
from .models import Review, ReviewImage, ReviewHelpful
from products.serializers import validate_catalog_image

MAX_REVIEW_IMAGES = 4


class ReviewImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReviewImage
        fields = ['id', 'image', 'created_at']


class PublicReviewSerializer(serializers.ModelSerializer):
    """What anyone may see. Never add contact details here."""
    user = serializers.SerializerMethodField()
    images = ReviewImageSerializer(many=True, read_only=True)
    is_helpful = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_slug = serializers.CharField(source='product.slug', read_only=True)

    class Meta:
        model = Review
        fields = [
            'id', 'user', 'product', 'product_name', 'product_slug', 'rating', 'title', 'comment',
            'quality_rating', 'value_rating', 'is_verified_purchase', 'helpful_count', 'images',
            'is_helpful', 'is_mine', 'is_approved', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'product', 'is_verified_purchase', 'helpful_count', 'is_approved', 'created_at', 'updated_at',
        ]

    def get_user(self, obj):
        return {'full_name': (obj.user.full_name or '').strip() or 'خریدار دیماه'}

    def get_is_mine(self, obj):
        request = self.context.get('request')
        return bool(request and request.user.is_authenticated and obj.user_id == request.user.id)

    def get_is_helpful(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return ReviewHelpful.objects.filter(user=request.user, review=obj).exists()
        return False


class ReviewSerializer(PublicReviewSerializer):
    """Moderation view for staff, who may need to contact the reviewer."""

    def get_user(self, obj):
        return {'id': obj.user_id, 'full_name': obj.user.full_name, 'mobile': obj.user.mobile, 'email': obj.user.email}


class CreateReviewSerializer(serializers.ModelSerializer):
    images = serializers.ListField(
        child=serializers.ImageField(),
        max_length=MAX_REVIEW_IMAGES,
        required=False,
        write_only=True
    )
    
    class Meta:
        model = Review
        fields = [
            'product', 'rating', 'title', 'comment',
            'quality_rating', 'value_rating', 'images'
        ]
    
    def validate_product(self, value):
        if not value.is_publicly_available:
            raise serializers.ValidationError('This product is unavailable.')
        return value

    def validate_images(self, value):
        return [validate_catalog_image(image) for image in value]

    def validate_rating(self, value):
        if not 1 <= value <= 5:
            raise serializers.ValidationError('Rating must be between 1 and 5')
        return value
    
    def create(self, validated_data):
        images_data = validated_data.pop('images', [])
        review = Review.objects.create(**validated_data)
        
        # Create review images
        for image_data in images_data:
            ReviewImage.objects.create(review=review, image=image_data)
        
        return review


class ReviewStatisticsSerializer(serializers.Serializer):
    average_rating = serializers.FloatField()
    total_reviews = serializers.IntegerField()
    rating_distribution = serializers.DictField()
