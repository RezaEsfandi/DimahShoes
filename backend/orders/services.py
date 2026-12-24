from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from products.models import ProductVariant
from .models import Coupon, Order


def release_order_reservation(order: Order) -> None:
    """Release stock reserved by a pending order.

    Call this inside transaction.atomic().
    """
    items = list(order.items.all())
    variant_ids = sorted({item.variant_id for item in items})
    variants = {
        variant.id: variant
        for variant in ProductVariant.objects.select_for_update().filter(id__in=variant_ids)
    }

    for item in items:
        variant = variants[item.variant_id]
        variant.reserved_stock = max(0, variant.reserved_stock - item.quantity)
        variant.save(update_fields=['reserved_stock', 'updated_at'])


def cancel_pending_order(order: Order) -> bool:
    """Cancel a pending order and release its reservation."""
    if order.status != 'pending':
        return False

    release_order_reservation(order)

    if order.coupon_id:
        coupon = Coupon.objects.select_for_update().get(pk=order.coupon_id)
        if coupon.usage_count > 0:
            coupon.usage_count -= 1
            coupon.save(update_fields=['usage_count'])

    order.status = 'cancelled'
    order.save(update_fields=['status', 'updated_at'])
    return True


def expire_stale_pending_orders() -> int:
    """Cancel stale unpaid orders that do not have an active payment attempt."""
    from payments.settlement import finish_interrupted, interrupted
    # Money may already be held for these; finish them before deciding that an order was never paid.
    finish_interrupted()
    timeout_minutes = getattr(settings, 'ORDER_RESERVATION_MINUTES', 30)
    cutoff = timezone.now() - timedelta(minutes=timeout_minutes)

    stale_ids = list(
        Order.objects.filter(status='pending', created_at__lt=cutoff)
        .exclude(payments__status='success')
        .values_list('id', flat=True)
        .distinct()
    )

    expired = 0
    for order_id in stale_ids:
        with transaction.atomic():
            order = Order.objects.select_for_update().get(id=order_id)
            if order.status != 'pending' or order.created_at >= cutoff:
                continue
            if order.payments.filter(status='success').exists():
                continue

            if interrupted().filter(order=order).exists():
                continue

            # Pending gateway attempts older than the reservation window are no
            # longer allowed to hold inventory indefinitely.
            order.payments.filter(status='pending', created_at__lt=cutoff).update(
                status='cancelled',
                updated_at=timezone.now(),
            )
            if order.payments.filter(status='pending').exists():
                continue

            if cancel_pending_order(order):
                expired += 1

    return expired
