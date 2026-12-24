from rest_framework import viewsets, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db import transaction
from .models import Payment
from .serializers import (
    PaymentSerializer, InitiatePaymentSerializer, VerifyPaymentSerializer
)
from .installments import Refused, offers, provider
from .settlement import settle
from .utils import GatewayUnavailable, get_zarinpal_payment_url, initiate_zarinpal_payment
from orders.models import Order
from accounts.integrations import INSTALLMENTS, installment_config, payment_config
import logging
import re
import secrets
from datetime import timedelta
from urllib.parse import urlencode, urlsplit, urlunsplit
from django.conf import settings

logger = logging.getLogger(__name__)
# ZarinPal closes an unpaid page after about this long.
SESSION_LIFETIME = timedelta(minutes=10)


def get_payment_url(payment):
    if payment.gateway in INSTALLMENTS:
        return payment.gateway_response['url']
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
    
    @action(detail=False, methods=['get'])
    def methods(self, request):
        """The ways to pay for a basket of this many Toman, main gateway first."""
        amount = request.query_params.get('amount', '')
        if not re.fullmatch(r'\d{1,10}', amount, re.ASCII):
            return Response({'amount': ['Send the amount in Toman.']}, status=400)
        main = payment_config()
        found = [{'slug': main['provider'], 'name': 'کارت بانکی', 'note': 'همهٔ مبلغ، با کارت‌های شتاب'}] if main['ready'] else []
        return Response(found + offers(int(amount)))

    @action(detail=False, methods=['post'])
    def initiate(self, request):
        """Open a payment for a pending order, or hand back the one already open."""
        main = payment_config()
        if not main['ready'] and not any(installment_config(slug)['ready'] for slug in INSTALLMENTS):
            return Response({'error': 'پرداخت اینترنتی هنوز راه نیفتاده است. سفارشتان ثبت شده و بعداً می‌توانید پرداخت کنید.'}, status=503)
        serializer = InitiatePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        slug = serializer.validated_data['gateway'] or main['provider']
        if slug not in INSTALLMENTS and slug != main['provider']:
            return Response({'error': 'این روش پرداخت در دسترس نیست. روش دیگری انتخاب کنید.'}, status=400)
        if not (installment_config(slug)['ready'] if slug in INSTALLMENTS else main['ready']):
            return Response({'error': 'این روش پرداخت الان در دسترس نیست. سفارشتان ثبت شده و می‌توانید با روش دیگری یا کمی بعد پرداخت کنید.'}, status=503)
        callback_url = serializer.validated_data['callback_url']
        order = Order.objects.filter(pk=serializer.validated_data['order_id'], user=request.user).first()
        if order is None:
            return Response({'error': 'Order not found'}, status=404)
        if order.status != 'pending':
            return Response({'error': 'این سفارش دیگر منتظر پرداخت نیست.'}, status=400)

        existing = order.payments.filter(status='pending', gateway=slug).order_by('-created_at').first()
        if existing and existing.gateway != 'demo' and existing.created_at < timezone.now() - SESSION_LIFETIME:
            # Its page has expired. It may still have been paid in a tab the customer closed.
            outcome = settle(existing)
            if outcome.status_code == 503:
                return outcome
            if outcome.status_code == 200:
                return Response({'payment_id': existing.pk, 'authority': existing.authority,
                                 'payment_url': f"{callback_url}?{urlencode({'Authority': existing.authority, 'Status': 'OK'})}"})
            order.refresh_from_db()
            existing = None
        if existing:
            return Response({'payment_id': existing.pk, 'authority': existing.authority, 'payment_url': get_payment_url(existing)})

        if slug in INSTALLMENTS:
            # The provider sees this reference and sends it back, so it says nothing about the customer.
            authority = f'{order.order_number}-{secrets.token_hex(5)}'
            origin = urlsplit(callback_url)
            try:
                details = provider(slug).open(order, authority, f'{origin.scheme}://{origin.netloc}/payment/return/{slug}', request.user.mobile or '')
            except (GatewayUnavailable, Refused) as error:
                logger.error('%s payment for order %s could not be opened: %s', slug, order.pk, error or 'no answer')
                return Response({'error': f"{INSTALLMENTS[slug]['name']} این خرید را باز نکرد. با روش دیگری پرداخت کنید یا کمی بعد دوباره امتحان کنید."}, status=502)
        elif slug == 'demo':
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
        payment = Payment.objects.create(user=request.user, order=order, amount=order.total, gateway=slug,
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
        return settle(payment, serializer.validated_data)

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

