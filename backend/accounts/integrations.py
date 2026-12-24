"""SMS and payment connections. The panel's values win; environment variables are the fallback.

Keys are encrypted with a key derived from SECRET_KEY and never leave the server again:
the panel only learns whether one is stored and its last four characters.
"""
import base64
import hashlib
import json
import logging
import re
from urllib.parse import urlsplit

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from rest_framework.exceptions import ValidationError

from .models import Integration

logger = logging.getLogger(__name__)

SMS_FIELDS = {
    # provider: (plain fields, secret fields, fields that must be filled before codes can be sent)
    'console': ((), (), ()),
    'kavenegar': (('template', 'sender'), ('api_key',), ('api_key',)),
    'smsir': (('template', 'param', 'sender'), ('api_key',), ('api_key', 'template')),
    'melipayamak': (('username', 'template', 'sender'), ('api_key',), ('username', 'api_key', 'template')),
    'ghasedak': (('template', 'param', 'sender'), ('api_key',), ('api_key', 'template')),
    'custom': (('url',), ('api_key',), ('url', 'api_key')),
}
PAYMENT_PROVIDERS = {'demo', 'zarinpal'}
UUID = re.compile(r'[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}')


def _cipher():
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(b'dimah-integrations:' + settings.SECRET_KEY.encode()).digest()))


def _load(name):
    row = Integration.objects.filter(name=name).first()
    if row is None:
        return None
    try:
        secrets = json.loads(_cipher().decrypt(row.secrets.encode())) if row.secrets else {}
    except InvalidToken:
        logger.error('Stored %s keys cannot be read; SECRET_KEY has changed. Enter them again in the panel.', name)
        secrets = {}
    return {**row.config, **secrets}


def _store(name, config, secrets):
    Integration.objects.update_or_create(name=name, defaults={
        'config': config, 'secrets': _cipher().encrypt(json.dumps(secrets).encode()).decode() if secrets else ''})


def _sms_from_environment():
    provider = settings.SMS_PROVIDER
    values = {
        'kavenegar': {'api_key': settings.KAVENEGAR_API_KEY, 'sender': settings.KAVENEGAR_SENDER, 'template': settings.KAVENEGAR_TEMPLATE},
        'ghasedak': {'api_key': settings.GHASEDAK_API_KEY, 'sender': settings.GHASEDAK_LINE_NUMBER, 'template': settings.GHASEDAK_TEMPLATE},
        'custom': {'api_key': settings.SMS_API_KEY, 'url': settings.SMS_API_URL},
    }.get(provider, {})
    return {'provider': provider, 'owner_mobile': settings.SITE_OWNER_MOBILE, **values}


def sms_config():
    config = _load('sms') or _sms_from_environment()
    provider = config.get('provider')
    known = provider in SMS_FIELDS and (provider != 'console' or settings.DEBUG)
    return {**config, 'ready': known and all(config.get(key) for key in SMS_FIELDS[provider][2])}


def payment_config():
    config = _load('payment') or {'provider': settings.PAYMENT_PROVIDER, 'sandbox': settings.ZARINPAL_SANDBOX,
                                  'merchant_id': settings.ZARINPAL_MERCHANT_ID}
    if config['provider'] == 'demo':
        ready = settings.DEBUG
    else:
        # Sandbox payments move no money, so a live shop must never accept one.
        ready = config['provider'] == 'zarinpal' and bool(config.get('merchant_id')) and (settings.DEBUG or not config.get('sandbox'))
    return {**config, 'ready': ready}


def _hint(value):
    return f'••••{value[-4:]}' if value and len(value) > 8 else ('••••' if value else '')


def describe():
    """What the panel may see."""
    sms, payment = sms_config(), payment_config()
    return {
        'test_mode_available': settings.DEBUG,
        'sms': {'provider': sms.get('provider', ''), 'owner_mobile': sms.get('owner_mobile', ''), 'ready': sms['ready'],
                'api_key_hint': _hint(sms.get('api_key', '')),
                **{key: str(sms.get(key) or '') for key in ('username', 'template', 'param', 'sender', 'url')}},
        'payment': {'provider': payment['provider'], 'sandbox': bool(payment.get('sandbox')), 'ready': payment['ready'],
                    'merchant_id_hint': _hint(payment.get('merchant_id', ''))},
    }


def _text(data, key, limit=200):
    value = data.get(key, '')
    if not isinstance(value, str) or len(value) > limit or any(ord(char) < 32 for char in value):
        raise ValidationError({key: 'مقدار معتبر نیست.'})
    return value.strip()


def save_sms(data):
    provider = data.get('provider')
    if provider not in SMS_FIELDS or (provider == 'console' and not settings.DEBUG):
        raise ValidationError({'provider': 'یکی از سرویس‌های فهرست را انتخاب کنید.'})
    plain, secret, required = SMS_FIELDS[provider]
    config = {key: _text(data, key) for key in plain}
    previous = _load('sms') or _sms_from_environment()
    # An empty box means "keep the stored key", but a key never follows a change of provider.
    kept = previous if previous.get('provider') == provider else {}
    if provider == 'custom' and kept.get('url') != config['url']:
        kept = {}
    secrets = {key: _text(data, key, 500) or kept.get(key, '') for key in secret}
    for key in required:
        if not {**config, **secrets}.get(key):
            raise ValidationError({key: 'این خانه را پر کنید.'})
    if provider in {'smsir', 'melipayamak'} and not re.fullmatch(r'\d{1,9}', config['template'], re.ASCII):
        raise ValidationError({'template': 'شناسهٔ قالب در این سرویس عدد است.'})
    if provider == 'custom':
        url = urlsplit(config['url'])
        if url.scheme != 'https' or not url.hostname or '.' not in url.hostname or url.username or re.fullmatch(r'[\d.:]+', url.hostname):
            raise ValidationError({'url': 'نشانی باید با https شروع شود و دامنه داشته باشد.'})
    owner = _text(data, 'owner_mobile', 20)
    if owner and not re.fullmatch(r'09\d{9}', owner, re.ASCII):
        raise ValidationError({'owner_mobile': 'موبایل را مثل 09123456789 بنویسید.'})
    _store('sms', {'provider': provider, 'owner_mobile': owner, **config}, secrets)


def save_payment(data):
    provider, sandbox = data.get('provider'), data.get('sandbox', False)
    if provider not in PAYMENT_PROVIDERS or (provider == 'demo' and not settings.DEBUG):
        raise ValidationError({'provider': 'یکی از درگاه‌های فهرست را انتخاب کنید.'})
    if type(sandbox) is not bool or (sandbox and not settings.DEBUG):
        raise ValidationError({'sandbox': 'حالت آزمایشی در فروشگاه واقعی روشن نمی‌شود.'})
    merchant = _text(data, 'merchant_id', 36) or payment_config().get('merchant_id', '')
    if provider == 'zarinpal' and not UUID.fullmatch(merchant):
        raise ValidationError({'merchant_id': 'کد پذیرنده ۳۶ نویسه است، مثل xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.'})
    _store('payment', {'provider': provider, 'sandbox': sandbox}, {'merchant_id': merchant} if merchant else {})
