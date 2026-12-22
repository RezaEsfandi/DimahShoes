import re

from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import OTPVerification, Address, NewsletterSubscriber, ContactMessage, SiteSetting

User = get_user_model()


class SendOTPSerializer(serializers.Serializer):
    mobile = serializers.RegexField(
        regex=r'^09\d{9}$',
        error_messages={
            'invalid': 'Mobile number must be in format: 09xxxxxxxxx'
        }
    )
    
    def validate_mobile(self, value):
        return value


class VerifyOTPSerializer(serializers.Serializer):
    mobile = serializers.RegexField(
        regex=r'^09\d{9}$',
        error_messages={
            'invalid': 'Mobile number must be in format: 09xxxxxxxxx'
        }
    )
    # Shape validation cannot claim a code. A conditional database UPDATE in
    # the view prevents concurrent pre-validation from issuing duplicate tokens.
    code = serializers.RegexField(regex=r'^[0-9]{6}$')


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'mobile', 'full_name', 'email', 'avatar', 'created_at']
        read_only_fields = ['id', 'mobile', 'created_at']


class UserProfileSerializer(serializers.ModelSerializer):
    def validate_avatar(self, value):
        from products.serializers import validate_catalog_image
        return validate_catalog_image(value)

    class Meta:
        model = User
        fields = ['id', 'mobile', 'full_name', 'email', 'avatar', 'created_at', 'updated_at']
        read_only_fields = ['id', 'mobile', 'created_at', 'updated_at']


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            'id', 'title', 'full_name', 'mobile', 'province', 'city',
            'address', 'postal_code', 'is_default', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
    
    def validate_mobile(self, value):
        if not re.fullmatch(r'09[0-9]{9}', value):
            raise serializers.ValidationError('Invalid mobile number format')
        return value


class AdminCustomerSerializer(serializers.ModelSerializer):
    orders_count = serializers.IntegerField(read_only=True)
    total_spent = serializers.DecimalField(max_digits=12, decimal_places=0, read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'mobile', 'full_name', 'email', 'is_active', 'is_staff',
            'orders_count', 'total_spent', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'mobile', 'is_staff', 'orders_count', 'total_spent', 'created_at', 'updated_at']


class NewsletterSubscriberSerializer(serializers.ModelSerializer):
    class Meta:
        model = NewsletterSubscriber
        fields = ['id', 'email', 'is_active', 'created_at']
        read_only_fields = ['id', 'is_active', 'created_at']


class ContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ['id', 'name', 'email', 'mobile', 'subject', 'message', 'is_read', 'created_at']
        read_only_fields = ['id', 'is_read', 'created_at']


class AdminNewsletterSubscriberSerializer(serializers.ModelSerializer):
    class Meta:
        model = NewsletterSubscriber
        fields = ['id', 'email', 'is_active', 'created_at']
        read_only_fields = ['id', 'email', 'created_at']


class AdminContactMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContactMessage
        fields = ['id', 'name', 'email', 'mobile', 'subject', 'message', 'is_read', 'created_at']
        read_only_fields = ['id', 'name', 'email', 'mobile', 'subject', 'message', 'created_at']


class SiteSettingSerializer(serializers.ModelSerializer):
    def to_internal_value(self, data):
        if isinstance(data, dict) and isinstance(data.get('key'), str) and data['key'].strip() == 'storefront_content':
            raise serializers.ValidationError({'key': 'برای محتوای منتشرشده از ویرایشگر اختصاصی /site-content استفاده کنید.'})
        return super().to_internal_value(data)

    class Meta:
        model = SiteSetting
        fields = ['id', 'key', 'value', 'updated_at']
        read_only_fields = ['id', 'updated_at']
