from rest_framework import viewsets, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db import transaction
from .models import Payment
from .serializers import (
    PaymentSerializer, InitiatePaymentSerializer, VerifyPaymentSerializer
)
from .utils import (
    GatewayUnavailable, get_zarinpal_payment_url, initiate_zarinpal_payment, verify_zarinpal_payment
)
from orders.models import Order
from products.models import Product, ProductVariant
from django.db.models import F
from accounts.integrations import payment_config
from accounts.utils import send_order_notification_to_owner
import logging
import secrets
from datetime import timedelta
from urllib.parse import urlencode, urlsplit, urlunsplit
from django.conf import settings

logger = logging.getLogger(__name__)
# ZarinPal closes an unpaid page after about this long.
SESSION_LIFETIME = timedelta(minutes=10)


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
    def initiate(self, request):
        """Open a payment for a pending order, or hand back the one already open."""
        gateway = payment_config()
        if not gateway['ready']:
            return Response({'error': 'پرداخت اینترنتی هنوز راه نیفتاده است. سفارشتان ثبت شده و بعداً می‌توانید پرداخت کنید.'}, status=503)
        serializer = InitiatePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        callback_url = serializer.validated_data['callback_url']
        order = Order.objects.filter(pk=serializer.validated_data['order_id'], user=request.user).first()
        if order is None:
            return Response({'error': 'Order not found'}, status=404)
        if order.status != 'pending':
            return Response({'error': 'این سفارش دیگر منتظر پرداخت نیست.'}, status=400)

        existing = order.payments.filter(status='pending', gateway=gateway['provider']).order_by('-created_at').first()
        if existing and existing.gateway == 'zarinpal' and existing.created_at < timezone.now() - SESSION_LIFETIME:
            # Its page has expired. It may still have been paid in a tab the customer closed.
            outcome = self.settle(existing)
            if outcome.status_code == 503:
                return outcome
            if outcome.status_code == 200:
                return Response({'payment_id': existing.pk, 'authority': existing.authority,
                                 'payment_url': f"{callback_url}?{urlencode({'Authority': existing.authority, 'Status': 'OK'})}"})
            existing = None
        if existing:
            return Response({'payment_id': existing.pk, 'authority': existing.authority, 'payment_url': get_payment_url(existing)})

        if gateway['provider'] == 'demo':
            authority, details = f'demo-{secrets.token_hex(24)}', {'callback_url': callback_url}
        else:
            try:
                success, authority, reason = initiate_zarinpal_payment(
                    amount=order.total, description=f'سفارش {order.order_number}', mobile=request.user.mobile, callback_url=callback_url)
            except GatewayUnavailable:
                success, reason = False, 'no answer'
            if not success:
                logger.error('Payment for order %s could not be opened: %s', order.pk, reason)
                return Response({'error': 'درگاه بانک جواب نداد. چند دقیقه بعد دوباره امتحان کنید.'}, status=502)
            details = None
        payment = Payment.objects.create(user=request.user, order=order, amount=order.total, gateway=gateway['provider'],
                                         authority=authority, gateway_response=details)
        return Response({'payment_id': payment.pk, 'authority': authority, 'payment_url': get_payment_url(payment)})

    @action(detail=False, methods=['post'])
    def verify(self, request):
        """The customer came back from the gateway. Only the gateway's own answer counts, never the address bar."""
        serializer = VerifyPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = Payment.objects.filter(authority=serializer.validated_data['authority'], user=request.user).first()
        if payment is None:
            return Response({'error': 'Payment not found'}, status=404)
        return self.settle(payment)

    @staticmethod
    def paid(payment):
        return Response({'success': True, 'ref_id': payment.ref_id, 'order_id': payment.order_id,
                         'order_number': payment.order.order_number, 'amount': int(payment.amount)})

    def settle(self, payment):
        if payment.status == 'success':
            return self.paid(payment)
        if payment.gateway == 'demo':
            if payment_config()['provider'] != 'demo' or not settings.DEBUG:
                return Response({'error': 'Demo payments are disabled.'}, status=404)
            if payment.status != 'pending':
                return Response({'error': 'پرداخت انجام نشد.'}, status=400)
        elif not payment_config()['ready'] or payment_config()['provider'] != 'zarinpal':
            return Response({'error': 'درگاه پرداخت در دسترس نیست. کمی بعد دوباره امتحان کنید.'}, status=503)
        # Verifying takes the money. For an order that is closed or paid another way, leave it unverified
        # and ZarinPal returns it to the customer.
        if payment.order.status != 'pending':
            return Response({'error': 'این سفارش دیگر منتظر پرداخت نیست. اگر مبلغی کم شده، بانک آن را برمی‌گرداند.'}, status=409)

        if payment.gateway == 'demo':
            if (payment.gateway_response or {}).get('outcome') != 'approved':
                return Response({'error': 'Complete the demo gateway before verification.'}, status=400)
            success, ref_id, card, reason = True, f'DEMO-{payment.pk}', '', None
        else:
            try:
                success, ref_id, card, reason = verify_zarinpal_payment(amount=payment.amount, authority=payment.authority)
            except GatewayUnavailable:
                return Response({'error': 'بانک هنوز نتیجه را اعلام نکرده است. یک دقیقه بعد همین صفحه را تازه کنید.'}, status=503)

        with transaction.atomic():
            order = Order.objects.select_for_update().get(pk=payment.order_id)
            payment = Payment.objects.select_for_update().select_related('order').get(pk=payment.pk)
            if payment.status == 'success':
                return self.paid(payment)
            if not success:
                payment.status = 'failed'
                payment.save(update_fields=['status', 'updated_at'])
                return Response({'error': reason}, status=400)

            items = list(order.items.all())
            variants = {variant.pk: variant for variant in ProductVariant.objects.select_for_update()
                        .filter(pk__in=sorted({item.variant_id for item in items}))}
            held = all(variants[item.variant_id].reserved_stock >= item.quantity
                       and variants[item.variant_id].stock >= item.quantity for item in items)
            payment.status, payment.ref_id, payment.tracking_code, payment.paid_at = 'success', ref_id, card, timezone.now()
            payment.save(update_fields=['status', 'ref_id', 'tracking_code', 'paid_at', 'updated_at'])
            if order.status != 'pending' or not held:
                # The order closed while the bank was answering. The money is recorded, and a person must refund it.
                logger.critical('Payment %s was taken but order %s could not be completed; refund it.', payment.pk, order.pk)
                return Response({'error': f'پول دریافت شد ولی سفارش بسته شده بود. با کد پیگیری {ref_id} با ما تماس بگیرید تا مبلغ را برگردانیم.'}, status=409)
            order.status, order.paid_at = 'paid', timezone.now()
            order.save(update_fields=['status', 'paid_at', 'updated_at'])
            for item in items:
                variant = variants[item.variant_id]
                variant.stock -= item.quantity
                variant.reserved_stock -= item.quantity
                variant.save(update_fields=['stock', 'reserved_stock', 'updated_at'])
                Product.objects.filter(pk=variant.product_id).update(sales_count=F('sales_count') + item.quantity, updated_at=timezone.now())

        payment.order = order
        try:
            send_order_notification_to_owner(order)
        except Exception as error:
            logger.error('Failed to notify the owner about order %s: %s', order.pk, type(error).__name__)
        return self.paid(payment)

    @action(detail=False, methods=['get', 'post'])
    def demo(self, request):
        if not settings.DEBUG or payment_config()['provider'] != 'demo':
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

