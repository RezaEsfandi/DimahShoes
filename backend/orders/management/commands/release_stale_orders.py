from django.core.management.base import BaseCommand

from orders.services import expire_stale_pending_orders


class Command(BaseCommand):
    help = 'Cancel stale unpaid orders and release their reserved stock.'

    def handle(self, *args, **options):
        count = expire_stale_pending_orders()
        self.stdout.write(self.style.SUCCESS(f'Released {count} stale order reservation(s).'))
