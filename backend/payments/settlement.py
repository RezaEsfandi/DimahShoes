"""Turning a payment into a paid order. The one place where that happens, for every gateway."""
import logging

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.response import Response

from accounts.integrations import INSTALLMENTS, installment_config, payment_config
from accounts.utils import send_order_notification_to_owner
from orders.models import Order
from products.models import Product, ProductVariant
from .installments import Refused, provider
from .models import Payment
from .utils import GatewayUnavailable, verify_zarinpal_payment

logger = logging.getLogger(__name__)
WAIT = 'بانک هنوز نتیجه را اعلام نکرده است. یک دقیقه بعد همین صفحه را تازه کنید.'


def paid(payment):
    return Response({'success': True, 'ref_id': payment.ref_id, 'order_id': payment.order_id,
                     'order_number': payment.order.order_number, 'amount': int(payment.amount)})


def _available(payment):
    if payment.gateway in INSTALLMENTS:
        # Switching a method off stops new payments; one already on its way must still be finished.
        return installment_config(payment.gateway)['complete']
    config = payment_config()
    return config['ready'] and config['provider'] == payment.gateway


def _ask(payment, returned):
    """(success, reference, receipt or card, reason) from the gateway itself."""
    if payment.gateway == 'demo':
        return True, f'DEMO-{payment.pk}', '', None
    if payment.gateway not in INSTALLMENTS:
        return verify_zarinpal_payment(amount=payment.amount, authority=payment.authority)
    success, reference, reason = provider(payment.gateway).confirm(payment, returned)
    payment.refresh_from_db(fields=['gateway_response'])
    return success, reference, (payment.gateway_response or {}).get('tracking', ''), reason


def settle(payment, returned=None):
    returned = returned or {}
    if payment.status == 'success':
        return paid(payment)
    if payment.gateway == 'demo':
        if payment_config()['provider'] != 'demo' or not settings.DEBUG:
            return Response({'error': 'Demo payments are disabled.'}, status=404)
        if payment.status != 'pending':
            return Response({'error': 'پرداخت انجام نشد.'}, status=400)
        if payment.order.status == 'pending' and (payment.gateway_response or {}).get('outcome') != 'approved':
            return Response({'error': 'Complete the demo gateway before verification.'}, status=400)
    elif not _available(payment):
        return Response({'error': 'درگاه پرداخت در دسترس نیست. کمی بعد دوباره امتحان کنید.'}, status=503)
    # Verifying takes the money. For an order that is closed or paid another way, leave it unverified
    # and the gateway returns it to the customer.
    if payment.order.status != 'pending':
        started = (payment.gateway_response or {}).get('stage')
        if payment.gateway in INSTALLMENTS and payment.status == 'pending' and (returned.get('state') == 'OK' or started):
            if started:
                logger.critical('Payment %s was being confirmed when order %s closed; check it with %s.', payment.pk, payment.order_id, payment.gateway)
            provider(payment.gateway).release(payment)
            Payment.objects.filter(pk=payment.pk).update(status='cancelled', updated_at=timezone.now())
        return Response({'error': 'این سفارش دیگر منتظر پرداخت نیست. اگر مبلغی کم شده، بانک آن را برمی‌گرداند.'}, status=409)
    if payment.gateway in INSTALLMENTS and payment.status != 'pending':
        return Response({'error': 'پرداخت انجام نشد. از صفحهٔ سفارش دوباره پرداخت کنید.'}, status=400)

    # Two answers at once (a double click, or the hourly check) must not ask the provider twice.
    lock = f'payment-settling:{payment.pk}'
    if not cache.add(lock, 1, 120):
        return Response({'error': WAIT}, status=503)
    try:
        payment.refresh_from_db()
        if payment.status == 'success':
            return paid(payment)
        success, ref_id, receipt, reason = _ask(payment, returned)
    except GatewayUnavailable:
        return Response({'error': WAIT}, status=503)
    except Refused as error:
        logger.error('Payment %s could not be checked: %s', payment.pk, error)
        return Response({'error': WAIT}, status=503)
    finally:
        cache.delete(lock)

    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=payment.order_id)
        payment = Payment.objects.select_for_update().select_related('order').get(pk=payment.pk)
        if payment.status == 'success':
            return paid(payment)
        if not success:
            payment.status = 'failed'
            payment.save(update_fields=['status', 'updated_at'])
            return Response({'error': reason}, status=400)

        items = list(order.items.all())
        variants = {variant.pk: variant for variant in ProductVariant.objects.select_for_update()
                    .filter(pk__in=sorted({item.variant_id for item in items}))}
        held = all(variants[item.variant_id].reserved_stock >= item.quantity
                   and variants[item.variant_id].stock >= item.quantity for item in items)
        payment.status, payment.ref_id, payment.tracking_code, payment.paid_at = 'success', ref_id, receipt, timezone.now()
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
    return paid(payment)


def interrupted():
    """Installment payments the provider was already asked to take when the connection broke."""
    return Payment.objects.filter(status='pending', gateway__in=list(INSTALLMENTS), gateway_response__stage__in=['verifying', 'verified'])


def finish_interrupted():
    for payment in interrupted().select_related('order')[:10]:
        try:
            settle(payment)
        except Exception as error:
            logger.error('Payment %s is still unfinished: %s', payment.pk, type(error).__name__)
