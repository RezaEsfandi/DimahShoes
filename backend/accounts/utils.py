"""Outgoing SMS. Providers follow their published APIs; failures come back as a Persian reason."""
import logging
import threading
from datetime import datetime, timezone

import requests

from .integrations import MAX_OWNERS, owner_mobiles, sms_config

logger = logging.getLogger(__name__)
TIMEOUT = 10


class SmsError(Exception):
    """The message was not accepted. The text is safe to show to shop staff."""


def _call(method, url, **kwargs):
    try:
        response = requests.request(method, url, timeout=TIMEOUT, allow_redirects=False, **kwargs)
    except requests.RequestException as error:
        # The exception text can contain the URL, and Kavenegar's URL contains the key.
        raise SmsError(f'به سرویس پیامک وصل نشدیم ({type(error).__name__}).') from None
    try:
        body = response.json()
    except ValueError:
        body = None
    if not isinstance(body, dict):
        body = {}
    return response, body


def _refused(detail):
    raise SmsError(f'سرویس پیامک نپذیرفت: {str(detail)[:200]}')


def _console(mobile, text):
    print(f'\n--- SMS (development, not sent) to {mobile} ---\n{text}\n---\n')


def _kavenegar(config, action, data):
    response, body = _call('post', f"https://api.kavenegar.com/v1/{config['api_key']}/{action}.json", data=data)
    status = (body.get('return') or {}).get('status', response.status_code)
    if status != 200:
        _refused((body.get('return') or {}).get('message') or f'خطای {status}')


def _smsir(config, path, data):
    response, body = _call('post', f'https://api.sms.ir/v1/send/{path}', json=data, headers={'x-api-key': config['api_key']})
    if response.status_code != 200 or body.get('status') != 1:
        _refused(body.get('message') or f'خطای {response.status_code}')


MELIPAYAMAK_ERRORS = {
    '0': 'نام کاربری یا رمز درست نیست.', '2': 'اعتبار پنل کافی نیست.', '-4': 'کد متن درست نیست یا هنوز تأیید نشده.',
    '-5': 'متغیرها با متن پیش‌فرض نمی‌خوانند.', '-1': 'دسترسی وب‌سرویس فعال نیست.', '-111': 'آی‌پی سرور مجاز نیست.',
    '-110': 'به جای رمز عبور باید ApiKey بگذارید.', '-109': 'باید آی‌پی مجاز را در پنل پیامک ثبت کنید.', '35': 'شمارهٔ گیرنده در لیست سیاه مخابرات است.',
}


def _melipayamak(config, method, data):
    response, body = _call('post', f'https://rest.payamak-panel.com/api/SendSMS/{method}',
                           data={'username': config['username'], 'password': config['api_key'], **data})
    value = str(body.get('Value', ''))
    # A delivery id is longer than 15 digits; anything shorter is an error number.
    if response.status_code != 200 or not (value.isdigit() and len(value) >= 15):
        _refused(MELIPAYAMAK_ERRORS.get(value) or f"خطای {value or response.status_code}")


def _ghasedak(config, action, data):
    response, body = _call('post', f'https://gateway.ghasedak.me/rest/api/v1/WebService/{action}', json=data,
                           headers={'ApiKey': config['api_key']})
    if not (body.get('isSuccess') or body.get('IsSuccess')):
        _refused(body.get('message') or body.get('Message') or f'خطای {response.status_code}')


def _custom(config, mobile, text):
    response, _ = _call('post', config['url'], json={'mobile': mobile, 'message': text},
                        headers={'Authorization': f"Bearer {config['api_key']}"})
    if not 200 <= response.status_code < 300:
        _refused(f'خطای {response.status_code}')


def deliver_code(mobile, code):
    """Sign-in codes go through the provider's approved template, which also reaches numbers that block adverts."""
    config = sms_config()
    if not config['ready']:
        raise SmsError('سرویس پیامک هنوز تنظیم نشده است.')
    provider, template = config['provider'], config.get('template')
    text = f'کد ورود شما: {code}\nتا ۲ دقیقه معتبر است.'
    if provider == 'console':
        _console(mobile, text)
    elif provider == 'kavenegar' and template:
        _kavenegar(config, 'verify/lookup', {'receptor': mobile, 'token': code, 'template': template})
    elif provider == 'smsir':
        _smsir(config, 'verify', {'mobile': mobile, 'templateId': int(template),
                                  'parameters': [{'name': config.get('param') or 'Code', 'value': code}]})
    elif provider == 'melipayamak':
        _melipayamak(config, 'BaseServiceNumber', {'text': code, 'to': mobile, 'bodyId': template})
    elif provider == 'ghasedak':
        _ghasedak(config, 'SendOtpSMS', {
            'sendDate': datetime.now(timezone.utc).isoformat(), 'receptors': [{'mobile': mobile, 'clientReferenceId': '1'}],
            'templateName': template, 'inputs': [{'param': config.get('param') or 'Code', 'value': code}], 'udh': False, 'isVoice': False})
    else:
        deliver_text(mobile, text)


def deliver_text(mobile, text, config=None):
    """Order news. Needs a sending line in the providers that separate it from codes."""
    config = config or sms_config()
    if not config['ready']:
        raise SmsError('سرویس پیامک هنوز تنظیم نشده است.')
    provider, sender = config['provider'], config.get('sender')
    if provider in {'smsir', 'melipayamak', 'ghasedak'} and not sender:
        raise SmsError('برای این پیامک باید شمارهٔ خط ارسال را هم وارد کنید.')
    if provider == 'console':
        _console(mobile, text)
    elif provider == 'kavenegar':
        _kavenegar(config, 'sms/send', {'receptor': mobile, 'message': text, **({'sender': sender} if sender else {})})
    elif provider == 'smsir':
        _smsir(config, 'bulk', {'lineNumber': int(sender) if sender.isdigit() else sender, 'messageText': text, 'mobiles': [mobile], 'sendDateTime': None})
    elif provider == 'melipayamak':
        _melipayamak(config, 'SendSMS', {'to': mobile, 'from': sender, 'text': text, 'isflash': 'false'})
    elif provider == 'ghasedak':
        _ghasedak(config, 'SendSingleSMS', {'message': text, 'receptor': mobile, 'lineNumber': sender,
                                            'sendDate': datetime.now(timezone.utc).isoformat(), 'clientReferenceId': '1', 'udh': False})
    else:
        _custom(config, mobile, text)


def _quietly(send, mobile, value, *config):
    try:
        send(mobile, value, *config)
        return True
    except SmsError as error:
        logger.error('SMS to %s failed: %s', f'{mobile[:4]}***{mobile[-2:]}', error)
        return False


def send_code(mobile, code):
    return _quietly(deliver_code, mobile, code)


def send_sms(mobile, message):
    return _quietly(deliver_text, mobile, message)


def order_news(order):
    """What the customer is told about where the order is now."""
    news = {'pending': 'منتظر پرداخت است.', 'paid': 'پرداخت شد و آماده‌اش می‌کنیم.', 'processing': 'در حال آماده‌سازی است.', 'shipped': 'ارسال شد.',
            'delivered': 'تحویل داده شد.', 'cancelled': 'لغو شد.', 'refunded': 'لغو و مبلغش برگردانده شد.'}.get(order.status, 'به‌روز شد.')
    code = f'\nکد رهگیری: {order.tracking_code}' if order.status == 'shipped' and order.tracking_code else ''
    return f'دیماه\nسفارش {order.order_number} {news}{code}'


def announce_payment(order):
    """Tells the shop's people and the buyer. The buyer is looking at a waiting page, so a slow provider is not waited for."""
    config = sms_config()
    news = f'سفارش تازه {order.order_number}\n{order.items.count()} قلم، {int(order.total):,} تومان'
    messages = [(mobile, news) for mobile in owner_mobiles(config.get('owner_mobile'))[:MAX_OWNERS]]
    if config['customer_news']:
        messages.append((order.user.mobile or order.shipping_mobile, order_news(order)))
    threads = [threading.Thread(target=_quietly, args=(deliver_text, mobile, text, config)) for mobile, text in messages]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(3)


def announce_shipping(order):
    """sent, simulated, failed, or off."""
    config = sms_config()
    if not config['customer_news']:
        return 'off'
    if not send_sms(order.shipping_mobile, order_news(order)):
        return 'failed'
    return 'simulated' if config['provider'] == 'console' else 'sent'
