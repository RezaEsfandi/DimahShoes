from rest_framework import serializers
from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    
    class Meta:
        model = Payment
        fields = [
            'id', 'order', 'order_number', 'amount', 'gateway',
            'status', 'authority', 'ref_id', 'tracking_code',
            'created_at', 'paid_at'
        ]
        read_only_fields = [
            'id', 'authority', 'ref_id', 'tracking_code',
            'status', 'created_at', 'paid_at'
        ]


class InitiatePaymentSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()
    # Empty means the shop's main gateway.
    gateway = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    callback_url = serializers.URLField()

    def validate_callback_url(self, value):
        from django.conf import settings
        from urllib.parse import urlsplit
        url = urlsplit(value)
        origin = f'{url.scheme}://{url.netloc}'
        if origin not in settings.CORS_ALLOWED_ORIGINS or url.path != '/payment/verify' or url.query or url.fragment:
            raise serializers.ValidationError('Return URL must be the configured storefront payment verification page.')
        return value


class VerifyPaymentSerializer(serializers.Serializer):
    authority = serializers.CharField(max_length=255)
    # What the installment gateways added to the return address. Hints only; the provider is asked either way.
    state = serializers.ChoiceField(choices=['OK', 'NOK'], required=False)
    tracking = serializers.RegexField(r'^[\w-]{4,64}$', required=False)
