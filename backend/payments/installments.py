"""Buy-now-pay-later gateways: SnappPay, TorobPay and DigiPay.

SnappPay and TorobPay speak the same protocol ("Online Purchase by Merchants" 1.7 for the first,
the company's own WooCommerce client for the second). DigiPay is its own. All three count in Rial
and send the customer back with a form, which the shop's /payment/return page receives.

Nothing the customer's browser says is believed: it only decides which question to ask the provider.
"""
import hashlib
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

import requests
from django.conf import settings
from django.core.cache import cache

from accounts.integrations import INSTALLMENTS, installment_config
from .models import Payment
from .utils import GatewayUnavailable

logger = logging.getLogger(__name__)
TRACKING = re.compile(r'[\w-]{4,64}', re.ASCII)


class Refused(Exception):
    """The provider answered no. The text is safe to show to staff."""


def rial(toman):
    return int(toman) * 10


def _host_allowed(slug, url):
    parts = urlsplit(url if isinstance(url, str) else '')
    host = parts.hostname or ''
    if settings.DEBUG and host in {'localhost', '127.0.0.1'}:
        return True
    return parts.scheme == 'https' and any(host == name or host.endswith('.' + name) for name in INSTALLMENTS[slug]['hosts'])


class Provider:
    def __init__(self, slug):
        self.slug = slug
        self.config = installment_config(slug)

    def _send(self, method, path, timeout=10, **kwargs):
        try:
            response = requests.request(method, self.config['base_url'].rstrip('/') + path, timeout=timeout, allow_redirects=False, **kwargs)
            body = response.json()
        except (requests.RequestException, ValueError) as error:
            logger.error('%s %s: no usable answer (%s)', self.slug, path.split('?')[0], type(error).__name__)
            raise GatewayUnavailable() from None
        if response.status_code >= 500 or not isinstance(body, dict):
            raise GatewayUnavailable()
        return response.status_code, body

    def _token(self, timeout=10, fresh=False):
        identity = ':'.join(str(self.config.get(key)) for key in ('base_url', 'client_id', 'username'))
        key = f'installment-token:{self.slug}:{hashlib.sha256(identity.encode()).hexdigest()}'
        token = None if fresh else cache.get(key)
        if token:
            return token
        status, body = self._send('post', self.token_path, timeout, auth=(self.config['client_id'], self.config['client_secret']),
                                  data={'grant_type': 'password', 'username': self.config['username'], 'password': self.config['password'], **self.token_scope})
        token = body.get('access_token')
        if not isinstance(token, str) or not token:
            logger.error('%s sign-in refused (%s)', self.slug, status)
            raise Refused('نام کاربری، رمز یا کلیدها پذیرفته نشد. اگر درست‌اند، بپرسید آی‌پی سرور را ثبت کرده‌اند یا نه.')
        try:
            life = int(body.get('expires_in') or 600)
        except (TypeError, ValueError):
            life = 600
        cache.set(key, token, max(30, min(life - 60, 3300)))
        return token

    def _ask(self, method, path, timeout=10, **kwargs):
        for fresh in (False, True):
            headers = {'Authorization': f'Bearer {self._token(timeout, fresh)}', 'Accept': 'application/json', **self.headers}
            status, body = self._send(method, path, timeout, headers=headers, **kwargs)
            if status != 401:
                return body
        raise Refused('سرویس ورود فروشگاه را نپذیرفت.')

    headers = {}
    token_scope = {}

    def offer(self, amount):
        """(may be shown, text from the provider) for a basket of this many Toman."""
        return True, ''

    def check(self):
        self._token(fresh=True)
        self.offer(1_000_000)

    def release(self, payment):
        """The customer paid for an order that can no longer be completed."""


class SnappStyle(Provider):
    token_path = '/api/online/v1/oauth/token'
    token_scope = {'scope': 'online-merchant'}

    def _call(self, method, path, timeout=10, **kwargs):
        body = self._ask(method, f'/api/online/{path}', timeout, **kwargs)
        if body.get('successful') is True and isinstance(body.get('response'), dict):
            return body['response']
        error = body.get('errorData') if isinstance(body.get('errorData'), dict) else {}
        raise Refused(f"کد {error.get('errorCode', '؟')}: {str(error.get('message') or 'بدون توضیح')[:150]}")

    def offer(self, amount):
        answer = self._call('get', 'offer/v1/eligible', 4, params={'amount': rial(amount)})
        return answer.get('eligible') is True, str(answer.get('description') or answer.get('title_message') or '')[:200]

    def open(self, order, reference, return_url, mobile):
        items = [{'id': item.variant_id, 'name': item.product_name, 'count': item.quantity, 'amount': rial(item.price),
                  'category': item.variant.product.category.name if item.variant.product.category else 'کفش'}
                 for item in order.items.select_related('variant__product__category')]
        answer = self._call('post', 'payment/v1/token', json={
            'amount': rial(order.total), 'discountAmount': rial(order.discount or 0), 'mobile': '+98' + mobile[1:] if mobile.startswith('0') else mobile,
            'paymentMethodTypeDto': 'INSTALLMENT', 'returnURL': return_url, 'transactionId': reference,
            'cartList': [{'cartId': order.pk, 'cartItems': items, 'totalAmount': rial(order.total), 'taxAmount': rial(order.tax or 0), 'isTaxIncluded': bool(order.tax),
                          'shippingAmount': rial(order.shipping_cost or 0), 'isShipmentIncluded': bool(order.shipping_cost)}]})
        token, url = answer.get('paymentToken'), answer.get('paymentPageUrl')
        if not isinstance(token, str) or not token or not _host_allowed(self.slug, url):
            raise Refused('نشانی صفحهٔ پرداخت معتبر نبود.')
        return {'token': token, 'url': url}

    def _status(self, token):
        try:
            return str(self._call('get', 'payment/v1/status', params={'paymentToken': token}).get('status', '')).upper()
        except Refused:
            return ''

    def confirm(self, payment, returned):
        """Verify holds the money, settle takes it. A lost answer is picked up from where it stopped."""
        details = payment.gateway_response or {}
        token, stage = details.get('token', ''), details.get('stage')

        def mark(value):
            details['stage'] = value
            Payment.objects.filter(pk=payment.pk).update(gateway_response=details)

        if stage is None and returned.get('state') != 'OK':
            # Refused, cancelled, or asked about later without word from the customer.
            status = self._status(token)
            if status not in {'VERIFY', 'SETTLE'}:
                if returned.get('state') == 'NOK':
                    self.release(payment)
                return False, '', 'پرداخت انجام نشد یا نیمه‌کاره ماند.'
            mark(stage := 'verified')
        if stage == 'verifying' and self._status(token) in {'VERIFY', 'SETTLE'}:
            mark(stage := 'verified')
        if stage != 'verified':
            mark('verifying')
            try:
                self._call('post', 'payment/v1/verify', json={'paymentToken': token})
            except Refused as error:
                if self._status(token) not in {'VERIFY', 'SETTLE'}:
                    logger.warning('%s did not confirm payment %s: %s', self.slug, payment.pk, error)
                    return False, '', 'پرداخت تأیید نشد.'
            mark('verified')
        try:
            self._call('post', 'payment/v1/settle', json={'paymentToken': token})
        except Refused as error:
            if self._status(token) != 'SETTLE':
                logger.error('%s holds payment %s but did not settle it: %s', self.slug, payment.pk, error)
                raise GatewayUnavailable() from None
        return True, payment.authority, None

    def release(self, payment):
        try:
            self._call('post', 'payment/v1/revert', json={'paymentToken': (payment.gateway_response or {}).get('token', '')})
        except (Refused, GatewayUnavailable):
            logger.warning('%s payment %s could not be reverted; an unverified one is returned by the provider.', self.slug, payment.pk)


class DigiPay(Provider):
    token_path = '/oauth/token'
    headers = {'Agent': 'WEB', 'Digipay-Version': '2022-02-02'}
    kind = 11  # every way of paying DigiPay has switched on for this shop
    undecided = {9004, 9011}  # in progress, outcome unknown

    def _call(self, path, data):
        body = self._ask('post', f'/{path}?type={self.kind}', json=data)
        result = body.get('result') if isinstance(body.get('result'), dict) else {}
        try:
            code = int(result.get('status'))
        except (TypeError, ValueError):
            raise GatewayUnavailable() from None
        if code in self.undecided:
            raise GatewayUnavailable()
        if code != 0:
            raise Refused(f"کد {code}: {str(result.get('message') or result.get('title') or 'بدون توضیح')[:150]}")
        return body

    def open(self, order, reference, return_url, mobile):
        body = self._call('tickets/business', {'amount': rial(order.total), 'providerId': reference, 'callbackUrl': return_url, 'cellNumber': mobile})
        ticket, url = body.get('ticket'), body.get('redirectUrl')
        if not isinstance(ticket, str) or not ticket or not _host_allowed(self.slug, url):
            raise Refused('نشانی صفحهٔ پرداخت معتبر نبود.')
        return {'token': ticket, 'url': url}

    def confirm(self, payment, returned):
        details = payment.gateway_response or {}
        receipt = returned.get('tracking') or details.get('tracking') or ''
        if not TRACKING.fullmatch(receipt):
            return False, '', 'پرداخت انجام نشد یا نیمه‌کاره ماند.'
        if Payment.objects.filter(gateway=self.slug, tracking_code=receipt).exclude(pk=payment.pk).exists():
            return False, '', 'این رسید مال سفارش دیگری است.'
        # Kept first, so an answer lost on the way can be asked for again.
        details.update(tracking=receipt, stage='verifying')
        Payment.objects.filter(pk=payment.pk).update(gateway_response=details)
        try:
            body = self._call('purchases/verify', {'trackingCode': receipt, 'providerId': payment.authority})
        except Refused as error:
            logger.warning('%s did not confirm payment %s: %s', self.slug, payment.pk, error)
            return False, '', 'پرداخت تأیید نشد.'
        if (body.get('providerId') not in (None, payment.authority)) or (body.get('amount') is not None and str(body['amount']) != str(rial(payment.amount))):
            logger.critical('%s receipt %s does not match payment %s', self.slug, receipt, payment.pk)
            return False, '', 'رسید پرداخت با این سفارش یکی نیست. با ما تماس بگیرید.'
        return True, str(body.get('rrn') or receipt), None


def provider(slug):
    return DigiPay(slug) if slug == 'digipay' else SnappStyle(slug)


def offers(amount):
    """The installment choices to show for this basket. A provider that is slow or down is simply left out."""
    known, asked = {}, {}
    for slug in INSTALLMENTS:
        config = installment_config(slug)
        if not config['ready'] or amount < config['min_amount'] or (config['max_amount'] and amount > config['max_amount']):
            continue
        key = f'installment-offer:{slug}:{amount}'
        answer = cache.get(key)
        if answer is None:
            asked[slug] = (provider(slug), key)
        known[slug] = (config['note'], answer)

    def ask(slug):
        gateway, key = asked[slug]
        try:
            answer = gateway.offer(amount)
        except (Refused, GatewayUnavailable) as error:
            logger.warning('%s offer unavailable: %s', slug, error or 'no answer')
            answer = (False, '')
        cache.set(key, answer, 60)
        return slug, answer

    if asked:
        # Side by side: the customer waits for the slowest one, not for all of them in turn.
        with ThreadPoolExecutor(len(asked)) as pool:
            for slug, answer in pool.map(ask, asked):
                known[slug] = (known[slug][0], answer)
    return [{'slug': slug, 'name': INSTALLMENTS[slug]['name'], 'note': note or answer[1]} for slug, (note, answer) in known.items() if answer[0]]
