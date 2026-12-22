from celery import shared_task

from .services import expire_stale_pending_orders


@shared_task(name='orders.release_stale_reservations')
def release_stale_reservations():
    return expire_stale_pending_orders()
