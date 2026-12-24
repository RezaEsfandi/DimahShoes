from unittest.mock import Mock, patch

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from accounts.integrations import save_sms, sms_config
from accounts.utils import announce_payment
from .models import Order

SMS = {'provider': 'kavenegar', 'api_key': 'K', 'sender': '1000', 'owner_mobile': '09120000009'}


@override_settings(DEBUG=False)
class OrderNewsTests(TestCase):
    def setUp(self):
        cache.clear()
        User = get_user_model()
        buyer = User.objects.create_user(mobile='09121111111')
        self.order = Order.objects.create(user=buyer, order_number='DM-7', subtotal=100, total=100, status='paid', shipping_mobile='09122222222')
        self.client = APIClient()
        self.client.force_authenticate(User.objects.create_superuser(mobile='09120000001', password='test-password'))
        save_sms(SMS)
        started = patch('accounts.utils.requests.request', return_value=Mock(status_code=200, json=lambda: {'return': {'status': 200}}))
        self.post = started.start()
        self.addCleanup(started.stop)

    def sent(self):
        found = sorted((call.kwargs['data']['receptor'], call.kwargs['data']['message']) for call in self.post.call_args_list)
        self.post.reset_mock()
        return found

    def move(self, status):
        return self.client.patch(f'/api/v1/admin/orders/{self.order.pk}/update_status/', {'status': status}, format='json')

    def track(self, code):
        return self.client.put(f'/api/v1/admin/orders/{self.order.pk}/', {'tracking_code': code}, format='json')

    def test_payment_is_told_to_the_owner_and_the_buyer(self):
        announce_payment(self.order)
        (owner, first), (buyer, second) = self.sent()
        self.assertEqual((owner, buyer), ('09120000009', '09121111111'))
        self.assertIn('سفارش تازه DM-7', first)
        self.assertIn('DM-7 پرداخت شد', second)

    def test_several_people_can_be_told_about_an_order(self):
        save_sms({**SMS, 'owner_mobile': '۰۹۱۲۰۰۰۰۰۰۹، 09120000008,,09120000009', 'customer_news': False})
        self.assertEqual(sms_config()['owner_mobile'], '09120000009,09120000008')
        announce_payment(self.order)
        self.assertEqual([mobile for mobile, _ in self.sent()], ['09120000008', '09120000009'])
        for bad in ('09120000009,123', ','.join(f'0912000000{n}' for n in range(6))):
            with self.assertRaises(ValidationError):
                save_sms({**SMS, 'owner_mobile': bad})
        save_sms({**SMS, 'owner_mobile': '', 'customer_news': False})
        announce_payment(self.order)
        self.assertEqual(self.sent(), [])

    def test_code_saved_first_goes_out_once_with_the_shipping_news(self):
        self.move('processing')
        self.track('900100')
        self.assertEqual(self.sent(), [])
        self.assertEqual(self.move('shipped').data['customer_notified'], 'sent')
        [(mobile, text)] = self.sent()
        self.assertEqual(mobile, '09122222222')
        self.assertIn('ارسال شد', text)
        self.assertIn('900100', text)
        self.assertEqual(self.move('shipped').status_code, 400)
        self.track('900100')
        self.move('delivered')
        self.assertEqual(self.sent(), [])

    def test_code_that_comes_later_is_sent_when_saved(self):
        self.move('processing')
        self.move('shipped')
        self.assertNotIn('رهگیری', self.sent()[0][1])
        self.assertEqual(self.track('900100').data['customer_notified'], 'sent')
        self.assertIn('900100', self.sent()[0][1])

    def test_switched_off_messages_cost_nothing_but_the_owner_still_hears(self):
        save_sms({**SMS, 'api_key': '', 'customer_news': False})
        self.assertFalse(sms_config()['customer_news'])
        announce_payment(self.order)
        self.assertEqual([mobile for mobile, _ in self.sent()], ['09120000009'])
        self.move('processing')
        self.assertEqual(self.move('shipped').data['customer_notified'], 'off')
        self.assertEqual(self.sent(), [])

    def test_a_failed_message_does_not_undo_the_shipping(self):
        self.post.side_effect = requests.Timeout()
        announce_payment(self.order)
        self.move('processing')
        self.assertEqual(self.move('shipped').data['customer_notified'], 'failed')
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'shipped')
