from datetime import timedelta
from unittest.mock import Mock, patch

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.integrations import installment_config, save_installment
from orders.models import Order, OrderItem
from orders.services import expire_stale_pending_orders
from products.models import Category, Color, Product, ProductVariant, Size
from .models import Payment

KEYS = {'enabled': True, 'client_id': 'shop', 'client_secret': 'secret-1', 'username': 'user', 'password': 'pass-1'}
BACK = 'http://localhost:3300/payment/verify'


class Company:
    """Answers like the documented services and remembers what it was asked."""

    def __init__(self, **answers):
        self.answers, self.asked = answers, []

    def __call__(self, method, url, **kwargs):
        name = url.split('?')[0].rstrip('/').split('/')[-1]
        if url.endswith('/oauth/token'):
            name = 'login'
        self.asked.append((name, kwargs))
        answer = self.answers.get(name, {'access_token': 'T', 'expires_in': 3600} if name == 'login' else None)
        if callable(answer):
            answer = answer()
        if isinstance(answer, Exception):
            raise answer
        status, body = answer if isinstance(answer, tuple) else (200, answer)
        return Mock(status_code=status, json=lambda: body)

    def names(self):
        return [name for name, _ in self.asked if name != 'login']


def yes(**response):
    return {'successful': True, 'response': response}


def no(code=1011):
    return {'successful': False, 'errorData': {'errorCode': code, 'message': 'no', 'data': None}}


@override_settings(PAYMENT_PROVIDER='zarinpal', ZARINPAL_MERCHANT_ID='6f1f0a2e-3c5b-4b7a-9f59-0f7f0d9b1c11', ZARINPAL_SANDBOX=False,
                   CORS_ALLOWED_ORIGINS=['http://localhost:3300'], DEBUG=False)
class InstallmentTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user(mobile='09123456789')
        category = Category.objects.create(name='کتانی', slug='sneaker')
        product = Product.objects.create(name='توسکا', slug='toska', category=category, base_price=1_500_000, is_active=True)
        self.variant = ProductVariant.objects.create(product=product, size=Size.objects.create(name='43'), color=Color.objects.create(name='مشکی', hex_code='#000000'),
                                                     sku='T-43', price=1_500_000, stock=5, reserved_stock=2)
        self.order = Order.objects.create(user=self.user, order_number='DM-1', subtotal=3_000_000, shipping_cost=50_000, discount=100_000, total=2_950_000)
        OrderItem.objects.create(order=self.order, variant=self.variant, product_name='توسکا', quantity=2, price=1_500_000)
        for slug in ('snapppay', 'digipay', 'torobpay'):
            save_installment(slug, KEYS)
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        notify = patch('payments.settlement.send_order_notification_to_owner')
        notify.start()
        self.addCleanup(notify.stop)

    def company(self, **answers):
        fake = Company(**answers)
        started = patch('payments.installments.requests.request', side_effect=fake)
        started.start()
        self.addCleanup(started.stop)
        return fake

    def initiate(self, gateway):
        return self.client.post('/api/v1/payments/initiate/', {'order_id': self.order.pk, 'gateway': gateway, 'callback_url': BACK}, format='json')

    def verify(self, payment, **returned):
        return self.client.post('/api/v1/payments/verify/', {'authority': payment.authority, **returned}, format='json')

    def open(self, gateway='snapppay', **details):
        return Payment.objects.create(user=self.user, order=self.order, amount=self.order.total, gateway=gateway, authority=f'DM-1-{gateway}',
                                      gateway_response={'token': 'PT', 'url': 'https://pay.snapppay.ir/x', **details})

    def assert_paid(self):
        self.order.refresh_from_db()
        self.variant.refresh_from_db()
        self.assertEqual((self.order.status, self.variant.stock, self.variant.reserved_stock), ('paid', 3, 0))

    def test_only_ready_and_eligible_ways_are_offered(self):
        company = self.company(eligible=yes(eligible=True, description='چهار قسط'))
        save_installment('torobpay', {**KEYS, 'enabled': False})
        save_installment('digipay', {**KEYS, 'max_amount': 1_000_000})
        found = self.client.get('/api/v1/payments/methods/?amount=2950000').data
        self.assertEqual([item['slug'] for item in found], ['zarinpal', 'snapppay'])
        self.assertEqual(found[1]['note'], 'چهار قسط')
        self.assertEqual(company.asked[-1][1]['params'], {'amount': 29_500_000})
        self.client.get('/api/v1/payments/methods/?amount=2950000')
        self.assertEqual(company.names(), ['eligible'])

    def test_a_silent_or_unwilling_company_never_blocks_the_checkout(self):
        save_installment('digipay', {**KEYS, 'enabled': False})
        for answer in (requests.Timeout(), yes(eligible=False), no(1013), (500, {}), {'successful': True, 'response': 'x'}):
            cache.clear()
            with patch('payments.installments.requests.request', side_effect=Company(eligible=answer)):
                self.assertEqual([item['slug'] for item in self.client.get('/api/v1/payments/methods/?amount=100').data], ['zarinpal'])
        self.assertEqual(self.client.get('/api/v1/payments/methods/?amount=-1').status_code, 400)
        self.assertEqual(APIClient().get('/api/v1/payments/methods/?amount=1').status_code, 401)

    def test_snapppay_gets_the_whole_basket_in_rial(self):
        company = self.company(token=yes(paymentToken='PT', paymentPageUrl='https://payment.snapppay.ir/PT'))
        response = self.initiate('snapppay')
        self.assertEqual(response.data['payment_url'], 'https://payment.snapppay.ir/PT')
        sent = company.asked[-1][1]['json']
        cart = sent['cartList'][0]
        self.assertEqual((sent['amount'], sent['discountAmount'], sent['mobile']), (29_500_000, 1_000_000, '+989123456789'))
        self.assertEqual((cart['shippingAmount'], cart['cartItems'][0]['amount'], cart['cartItems'][0]['count']), (500_000, 15_000_000, 2))
        self.assertEqual(sum(item['amount'] * item['count'] for item in cart['cartItems']) + cart['shippingAmount'] - sent['discountAmount'], sent['amount'])
        self.assertEqual(sent['returnURL'], 'http://localhost:3300/payment/return/snapppay')
        self.assertEqual(sent['transactionId'], response.data['authority'])
        self.assertEqual(self.initiate('snapppay').data['authority'], response.data['authority'])
        self.assertEqual(company.names(), ['token'])

    def test_customers_are_only_sent_to_the_company_itself(self):
        for url in ('https://evil.example/x', 'http://payment.snapppay.ir/x', 'https://snapppay.ir.evil.example/', 'https://notsnapppay.ir/', None):
            with patch('payments.installments.requests.request', side_effect=Company(token=yes(paymentToken='PT', paymentPageUrl=url))):
                self.assertEqual(self.initiate('snapppay').status_code, 502, url)
        self.assertFalse(Payment.objects.exists())

    def test_a_way_that_is_off_or_unknown_cannot_be_used(self):
        company = self.company()
        save_installment('snapppay', {**KEYS, 'enabled': False})
        self.assertEqual(self.initiate('snapppay').status_code, 503)
        self.assertEqual(self.initiate('demo').status_code, 400)
        self.assertEqual(self.initiate('nothing').status_code, 400)
        self.assertEqual(company.asked, [])

    def test_verify_then_settle_pays_the_order_once(self):
        company, payment = self.company(verify=yes(transactionId='1'), settle=yes(transactionId='1')), self.open()
        self.assertEqual(self.verify(payment, state='OK').status_code, 200)
        self.assertEqual(self.verify(payment, state='OK').status_code, 200)
        self.assertEqual(company.names(), ['verify', 'settle'])
        self.assert_paid()

    def test_an_ok_in_the_address_bar_buys_nothing(self):
        self.company(verify=no(), status=yes(status='PENDING'))
        payment = self.open()
        self.assertEqual(self.verify(payment, state='OK').status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'pending')
        self.assertEqual(self.verify(payment, state='OK').status_code, 400)

    def test_a_refused_payment_is_reverted_and_can_be_tried_again(self):
        company, payment = self.company(status=yes(status='FAILED'), revert=yes(transactionId='1')), self.open()
        self.assertEqual(self.verify(payment, state='NOK').status_code, 400)
        self.assertEqual(company.names(), ['status', 'revert'])
        payment.refresh_from_db()
        self.assertEqual(payment.status, 'failed')

    def test_a_lost_verify_answer_is_not_asked_twice(self):
        payment = self.open()
        with patch('payments.installments.requests.request', side_effect=Company(verify=requests.Timeout())):
            self.assertEqual(self.verify(payment, state='OK').status_code, 503)
        company = self.company(status=yes(status='VERIFY'), settle=yes(transactionId='1'))
        self.assertEqual(self.verify(payment, state='OK').status_code, 200)
        self.assertEqual(company.names(), ['status', 'settle'])
        self.assert_paid()

    def test_a_lost_settle_answer_is_finished_by_the_hourly_job(self):
        payment = self.open()
        with patch('payments.installments.requests.request', side_effect=Company(verify=yes(transactionId='1'), settle=requests.Timeout())):
            self.assertEqual(self.verify(payment, state='OK').status_code, 503)
        old = timezone.now() - timedelta(hours=2)
        Order.objects.update(created_at=old)
        Payment.objects.update(created_at=old)
        with patch('payments.installments.requests.request', side_effect=requests.Timeout()):
            self.assertEqual(expire_stale_pending_orders(), 0)
        self.company(settle=no(1053), status=yes(status='SETTLE'))
        self.assertEqual(expire_stale_pending_orders(), 0)
        self.assert_paid()

    def test_money_for_a_closed_order_goes_back(self):
        company, payment = self.company(revert=yes(transactionId='1')), self.open()
        Order.objects.update(status='cancelled')
        self.assertEqual(self.verify(payment, state='OK').status_code, 409)
        self.assertEqual(company.names(), ['revert'])
        payment.refresh_from_db()
        self.assertEqual(payment.status, 'cancelled')

    def test_an_expired_sign_in_is_renewed_once(self):
        answers = iter([(401, {}), yes(transactionId='1')])
        company, payment = self.company(verify=lambda: next(answers), settle=yes(transactionId='1')), self.open()
        self.assertEqual(self.verify(payment, state='OK').status_code, 200)
        self.assertEqual([name for name, _ in company.asked], ['login', 'verify', 'login', 'verify', 'settle'])

    def test_switching_a_way_off_still_finishes_a_payment_on_its_way(self):
        payment = self.open()
        save_installment('snapppay', {**KEYS, 'enabled': False})
        self.company(verify=yes(transactionId='1'), settle=yes(transactionId='1'))
        self.assertEqual(self.verify(payment, state='OK').status_code, 200)

    def test_another_customer_cannot_finish_the_payment(self):
        company, payment = self.company(), self.open()
        self.client.force_authenticate(get_user_model().objects.create_user(mobile='09120000009'))
        self.assertEqual(self.verify(payment, state='OK').status_code, 404)
        self.assertEqual(company.asked, [])

    def test_digipay_ticket_and_receipt(self):
        company = self.company(business={'result': {'status': 0}, 'ticket': 'TK', 'redirectUrl': 'https://web.mydigipay.com/TK'})
        reference = self.initiate('digipay').data['authority']
        self.assertEqual(company.asked[-1][1]['json'], {'amount': 29_500_000, 'providerId': reference, 'cellNumber': '09123456789',
                                                        'callbackUrl': 'http://localhost:3300/payment/return/digipay'})
        company.answers['verify'] = {'result': {'status': 0}, 'providerId': reference, 'amount': 29_500_000, 'trackingCode': '12345', 'rrn': '998'}
        payment = Payment.objects.get()
        self.assertEqual(self.verify(payment, state='OK', tracking='12345').data['ref_id'], '998')
        self.assertEqual(company.asked[-1][1]['json'], {'trackingCode': '12345', 'providerId': reference})
        self.assert_paid()

    def test_digipay_receipt_must_belong_to_this_order(self):
        self.company(verify={'result': {'status': 0}, 'providerId': 'DM-1-digipay', 'amount': 10_000})
        self.assertEqual(self.verify(self.open('digipay'), state='OK', tracking='12345').status_code, 400)
        other = Order.objects.create(user=self.user, order_number='DM-2', subtotal=1, total=1)
        Payment.objects.create(user=self.user, order=other, amount=1, gateway='digipay', authority='DM-2-x', status='success', tracking_code='777777')
        Payment.objects.filter(authority='DM-1-digipay').update(status='pending', gateway_response={})
        self.assertEqual(self.verify(Payment.objects.get(authority='DM-1-digipay'), state='OK', tracking='777777').status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'pending')

    def test_digipay_undecided_answer_waits(self):
        payment = self.open('digipay')
        self.company(verify={'result': {'status': 9011}})
        self.assertEqual(self.verify(payment, state='OK', tracking='12345').status_code, 503)
        payment.refresh_from_db()
        self.assertEqual((payment.status, payment.gateway_response['tracking']), ('pending', '12345'))

    def test_keys_stay_with_the_account_they_were_given_for(self):
        save_installment('snapppay', {**KEYS, 'client_secret': '', 'password': ''})
        self.assertEqual(installment_config('snapppay')['client_secret'], 'secret-1')
        save_installment('snapppay', {**KEYS, 'enabled': False, 'username': 'other', 'client_secret': '', 'password': ''})
        self.assertFalse(installment_config('snapppay')['complete'])
