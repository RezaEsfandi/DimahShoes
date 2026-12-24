"""ZarinPal v4. Prices in the shop are Toman, and the gateway assumes Rial unless told otherwise."""
import logging

import requests

from accounts.integrations import payment_config

logger = logging.getLogger(__name__)
LIVE = 'https://payment.zarinpal.com/pg/'
SANDBOX = 'https://sandbox.zarinpal.com/pg/'

# Reasons shop staff can act on.
ERRORS = {
    -9: 'اطلاعات پرداخت پذیرفته نشد. کد پذیرنده و مبلغ را بررسی کنید.', -10: 'کد پذیرنده یا آی‌پی سرور درست نیست.',
    -11: 'درگاه هنوز فعال نشده است. با پشتیبانی زرین‌پال تماس بگیرید.', -12: 'تلاش‌ها زیاد شد. کمی بعد دوباره امتحان کنید.',
    -13: 'سقف تراکنش درگاه پر شده است. مدارک را در زرین‌پال کامل کنید.', -14: 'دامنهٔ سایت با دامنهٔ ثبت‌شده در زرین‌پال یکی نیست.',
    -15: 'درگاه تعلیق شده است. با پشتیبانی زرین‌پال تماس بگیرید.', -16: 'سطح تأیید پذیرنده کافی نیست.', -17: 'سطح تأیید پذیرنده کافی نیست.',
}


class GatewayUnavailable(Exception):
    """No answer either way, so the payment must stay open."""


def _call(base, action, data):
    try:
        response = requests.post(f'{base}v4/payment/{action}.json', json=data, headers={'Accept': 'application/json'}, timeout=10)
        body = response.json()
    except (requests.RequestException, ValueError) as error:
        logger.error('ZarinPal %s: no usable answer (%s)', action, type(error).__name__)
        raise GatewayUnavailable() from None
    if response.status_code >= 500 or not isinstance(body, dict):
        raise GatewayUnavailable()
    # Success carries errors: [] and failure carries data: [] or {}.
    result = body.get('data') if isinstance(body.get('data'), dict) else {}
    errors = body.get('errors')
    errors = errors[0] if isinstance(errors, list) and errors else errors
    code = result.get('code') or (errors.get('code') if isinstance(errors, dict) else None)
    if code is None:
        raise GatewayUnavailable()
    return result, code


def _base(authority):
    # Every sandbox authority starts with S, so an attempt is checked where it was opened.
    return SANDBOX if authority.startswith('S') else LIVE


def initiate_zarinpal_payment(amount, description, mobile, callback_url):
    """Returns (success, authority, reason)."""
    config = payment_config()
    data = {'merchant_id': config['merchant_id'], 'amount': int(amount), 'currency': 'IRT',
            'description': description, 'callback_url': callback_url}
    if mobile:
        data['metadata'] = {'mobile': mobile}
    result, code = _call(SANDBOX if config.get('sandbox') else LIVE, 'request', data)
    if code == 100 and result.get('authority'):
        return True, result['authority'], None
    logger.error('ZarinPal refused a payment request: %s', code)
    return False, None, ERRORS.get(code, f'زرین‌پال درخواست را نپذیرفت (کد {code}).')


def verify_zarinpal_payment(amount, authority):
    """Returns (success, reference, card, reason). Verifying is also what makes ZarinPal keep the money."""
    config = payment_config()
    if authority.startswith('S') and not config.get('sandbox'):
        return False, None, None, 'پرداخت آزمایشی در این فروشگاه پذیرفته نیست.'
    result, code = _call(_base(authority), 'verify', {
        'merchant_id': config['merchant_id'], 'amount': int(amount), 'currency': 'IRT', 'authority': authority})
    if code in (100, 101):  # 101: already verified, which is still a paid order
        return True, str(result.get('ref_id', '')), result.get('card_pan') or '', None
    logger.warning('ZarinPal did not confirm a payment: %s', code)
    return False, None, None, 'پرداخت انجام نشد یا نیمه‌کاره ماند.'


def get_zarinpal_payment_url(authority):
    return f'{_base(authority)}StartPay/{authority}'
