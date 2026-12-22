from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db import transaction
from .models import Payment
from .serializers import (
    PaymentSerializer, InitiatePaymentSerializer, VerifyPaymentSerializer
)
from .utils import (
    initiate_zarinpal_payment, verify_zarinpal_payment, get_zarinpal_payment_url
)
from orders.models import Order
from products.models import Product, ProductVariant
from django.db.models import F
from accounts.utils import send_order_notification_to_owner
import logging
import secrets
from urllib.parse import urlencode, urlsplit, urlunsplit
from django.conf import settings

logger = logging.getLogger(__name__)


def get_payment_url(payment):
    if payment.gateway == 'demo':
        callback = (payment.gateway_response or {})['callback_url']
        origin = urlsplit(callback)
        return urlunsplit((origin.scheme, origin.netloc, '/payment/demo', urlencode({'authority': payment.authority}), ''))
    return get_zarinpal_payment_url(payment.authority)


def demo_callback_url(payment):
    callback = urlsplit(payment.gateway_response['callback_url'])
    return urlunsplit((callback.scheme, callback.netloc, callback.path, urlencode({
        'Authority': payment.authority,
        'Status': 'OK' if payment.gateway_response.get('outcome') == 'approved' else 'NOK',
    }), ''))


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """
    List and retrieve payments
    """
    serializer_class = PaymentSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        return Payment.objects.filter(user=self.request.user)
    
    @action(detail=False, methods=['post'])
    @transaction.atomic
    def initiate(self, request):
        """Initiate payment for an order"""
        if settings.PAYMENT_PROVIDER == 'demo' and not settings.DEBUG:
            return Response({'error': 'Demo payments are disabled in production.'}, status=503)
        if not settings.DEBUG and (settings.PAYMENT_PROVIDER != 'zarinpal' or not settings.ZARINPAL_MERCHANT_ID):
            return Response({'error': 'Payment service is not configured.'}, status=503)
        serializer = InitiatePaymentSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        order_id = serializer.validated_data['order_id']
        callback_url = serializer.validated_data['callback_url']
        
        # Get order
        try:
            order = Order.objects.select_for_update().get(id=order_id, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Check if order already paid
        if order.status != 'pending':
            return Response(
                {'error': 'Order already processed'},
                status=status.HTTP_400_BAD_REQUEST
            )

        existing_payment = order.payments.filter(status='pending').order_by('-created_at').first()
        if existing_payment:
            return Response({
                'payment_id': existing_payment.id,
                'authority': existing_payment.authority,
                'payment_url': get_payment_url(existing_payment),
            })

        if settings.PAYMENT_PROVIDER == 'demo':
            payment = Payment.objects.create(user=request.user, order=order, amount=order.total,
                                             gateway='demo', authority=f'demo-{secrets.token_hex(24)}',
                                             gateway_response={'callback_url': callback_url})
            return Response({'payment_id': payment.id, 'authority': payment.authority,
                             'payment_url': get_payment_url(payment)})

        # Initiate payment with ZarinPal
        success, authority, error = initiate_zarinpal_payment(
            amount=order.total,
            description=f"پرداخت سفارش {order.order_number}",
            mobile=request.user.mobile,
            callback_url=callback_url
        )
        
        if not success:
            return Response(
                {'error': error},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
        
        # Create payment record
        payment = Payment.objects.create(
            user=request.user,
            order=order,
            amount=order.total,
            gateway='zarinpal',
            authority=authority,
            status='pending'
        )
        
        payment_url = get_zarinpal_payment_url(authority)
        
        return Response({
            'payment_id': payment.id,
            'authority': authority,
            'payment_url': payment_url
        })
    
    @action(detail=False, methods=['post'])
    def verify(self, request):
        """Verify a payment and finalize reserved inventory atomically."""
        serializer = VerifyPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        authority = serializer.validated_data['authority']

        try:
            payment = Payment.objects.get(authority=authority, user=request.user)
        except Payment.DoesNotExist:
            return Response({'error': 'Payment not found'}, status=status.HTTP_404_NOT_FOUND)

        if payment.status != 'pending':
            if payment.status == 'success':
                return Response({
                    'success': True,
                    'message': 'این پرداخت قبلا انجام شده است',
                    'ref_id': payment.ref_id,
                    'order_id': payment.order.id,
                    'amount': int(payment.amount),
                })
            return Response(
                {'error': 'Payment already processed'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if payment.gateway == 'demo':
            if not settings.DEBUG or settings.PAYMENT_PROVIDER != 'demo':
                return Response({'error': 'Demo payments are disabled.'}, status=404)
            if (payment.gateway_response or {}).get('outcome') != 'approved':
                return Response({'error': 'Complete the demo gateway before verification.'}, status=400)
            success, ref_id, tracking_code, error = True, f'DEMO-{payment.pk}', '', None
        else:
            if not settings.DEBUG and (settings.PAYMENT_PROVIDER != 'zarinpal' or not settings.ZARINPAL_MERCHANT_ID):
                return Response({'error': 'Payment service is not configured.'}, status=503)
            success, ref_id, tracking_code, error = verify_zarinpal_payment(
                amount=payment.amount, authority=authority,
            )

        with transaction.atomic():
            payment = Payment.objects.select_for_update().select_related('order').get(pk=payment.pk)
            order = Order.objects.select_for_update().get(pk=payment.order_id)

            if payment.status == 'success':
                return Response({
                    'success': True,
                    'message': 'این پرداخت قبلا انجام شده است',
                    'ref_id': payment.ref_id,
                    'order_id': order.id,
                    'amount': int(payment.amount),
                })

            if not success:
                payment.status = 'failed'
                payment.save(update_fields=['status', 'updated_at'])
                return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)

            if order.status != 'pending':
                return Response(
                    {'error': 'Order is no longer payable'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            items = list(order.items.all())
            variant_ids = sorted({item.variant_id for item in items})
            variants = {
                variant.id: variant
                for variant in ProductVariant.objects.select_for_update()
                .select_related('product')
                .filter(id__in=variant_ids)
            }

            for item in items:
                variant = variants[item.variant_id]
                if variant.reserved_stock < item.quantity or variant.stock < item.quantity:
                    return Response(
                        {'error': 'Reserved stock is no longer available for this order'},
                        status=status.HTTP_409_CONFLICT,
                    )

            payment.status = 'success'
            payment.ref_id = ref_id
            payment.tracking_code = tracking_code
            payment.paid_at = timezone.now()
            payment.save(
                update_fields=['status', 'ref_id', 'tracking_code', 'paid_at', 'updated_at']
            )

            order.status = 'paid'
            order.paid_at = timezone.now()
            order.save(update_fields=['status', 'paid_at', 'updated_at'])

            for item in items:
                variant = variants[item.variant_id]
                variant.stock -= item.quantity
                variant.reserved_stock -= item.quantity
                variant.save(update_fields=['stock', 'reserved_stock', 'updated_at'])

                Product.objects.filter(pk=variant.product_id).update(sales_count=F('sales_count') + item.quantity,
                                                                    updated_at=timezone.now())

        try:
            send_order_notification_to_owner(order)
            logger.info("Order notification sent to owner for order %s", order.id)
        except Exception as exc:
            logger.error("Failed to send order notification: %s", exc)

        return Response({
            'success': True,
            'ref_id': ref_id,
            'tracking_code': tracking_code,
            'order_number': order.order_number,
            'amount': int(payment.amount),
            'order_id': order.id,
        })

    @action(detail=False, methods=['get', 'post'])
    def demo(self, request):
        if not settings.DEBUG or settings.PAYMENT_PROVIDER != 'demo':
            return Response(status=404)
        authority = request.query_params.get('authority') if request.method == 'GET' else request.data.get('authority')
        with transaction.atomic():
            payment = Payment.objects.select_for_update().filter(user=request.user, gateway='demo', authority=authority).first()
            if not payment:
                return Response({'error': 'Payment not found'}, status=404)
            if request.method == 'GET':
                data = {'amount': int(payment.amount), 'order_id': payment.order_id, 'status': payment.status,
                        'outcome': (payment.gateway_response or {}).get('outcome')}
                if data['outcome'] == 'approved':
                    data['callback_url'] = demo_callback_url(payment)
                return Response(data)
            outcome = request.data.get('outcome')
            if outcome not in {'approved', 'failed', 'cancelled'}:
                return Response({'error': 'Invalid outcome'}, status=400)
            if payment.status != 'pending' or (payment.gateway_response or {}).get('outcome'):
                return Response({'error': 'Payment already processed'}, status=409)
            payment.gateway_response = {**(payment.gateway_response or {}), 'outcome': outcome}
            if outcome != 'approved':
                payment.status = 'cancelled' if outcome == 'cancelled' else 'failed'
            payment.save(update_fields=['gateway_response', 'status', 'updated_at'])
            return Response({'callback_url': demo_callback_url(payment)})

