"""Whitelisted plain-text publication contract; never expose generic site settings."""
import copy
import html
import json
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

from rest_framework.exceptions import ValidationError

from .models import SiteSetting


SETTING_KEY = 'storefront_content'
DEFAULT_CONTENT = json.loads(Path(__file__).with_name('storefront_defaults.json').read_text(encoding='utf-8'))

# Scalars are (kind, maximum length); object/list schemas are explicit whitelists.
SHORT = ('text', 300)
TEXT = ('text', 4000)
BODY = ('text', 12000)
LINK = ('link', 2048)
IMAGE = ('image', 2048)
BOOL = ('bool', None)
LINK_ITEM = {'label': SHORT, 'href': LINK}
BANNER = {'enabled': BOOL, 'eyebrow': SHORT, 'title': SHORT, 'description': TEXT, 'image': IMAGE,
          'cta_label': SHORT, 'cta_href': LINK}
PAGE = {'enabled': BOOL, 'title': SHORT, 'eyebrow': SHORT, 'description': TEXT, 'image': IMAGE,
        'sections': [{'title': SHORT, 'body': BODY}], 'cta_label': SHORT, 'cta_href': LINK}
SCHEMA = {
    'version': ('version', None),
    'brand': {'name': SHORT, 'tagline': SHORT, 'description': TEXT, 'logo': IMAGE, 'logo_alt': SHORT},
    'contact': {'phone': SHORT, 'mobile': SHORT, 'email': SHORT, 'address': TEXT, 'hours': TEXT,
                'instagram': LINK, 'telegram': LINK, 'whatsapp': LINK},
    'announcement': {'enabled': BOOL, 'text': TEXT, 'href': LINK},
    'navigation_auto_categories': BOOL,
    'service_navigation': [{**LINK_ITEM, 'enabled': BOOL}],
    'navigation': [{**LINK_ITEM, 'accent': BOOL, 'enabled': BOOL}],
    'footer': {'copyright': TEXT, 'description': TEXT, 'newsletter_title': SHORT, 'newsletter_text': TEXT,
               'customer_title': SHORT, 'about_title': SHORT, 'story_label': SHORT, 'credit_text': SHORT,
               'customer_links': [LINK_ITEM], 'about_links': [LINK_ITEM],
               'enamad': ('enamad', 2000), 'enamad_meta': ('enamad_meta', 300)},
    'home': {
        'categories_title': SHORT, 'categories_subtitle': TEXT,
        'benefits_title': SHORT, 'benefits_subtitle': TEXT,
        'hero': {'enabled': BOOL, 'eyebrow': SHORT, 'title': SHORT, 'description': TEXT, 'image': IMAGE,
                 'live': BOOL, 'primary_label': SHORT, 'primary_href': LINK, 'secondary_label': SHORT, 'secondary_href': LINK},
        'best_sellers': {'enabled': BOOL, 'title': SHORT, 'subtitle': TEXT, 'link_label': SHORT, 'href': LINK},
        'seasonal': BANNER, 'story': BANNER,
        'testimonials': {'enabled': BOOL, 'title': SHORT, 'subtitle': TEXT},
    },
    'catalog': {'price_steps': [{'amount': ('amount', 1_000_000_000)}]},
    'benefits': [{'title': SHORT, 'description': TEXT, 'icon': ('icon', 20), 'enabled': BOOL}],
    'pages': {
        'about': PAGE, 'privacy': PAGE, 'returns': PAGE, 'shipping': PAGE,
        'contact': {'title': SHORT, 'eyebrow': SHORT, 'description': TEXT, 'image': IMAGE,
                    'form_title': SHORT, 'form_description': TEXT},
        'faq': {'title': SHORT, 'eyebrow': SHORT, 'description': TEXT,
                'items': [{'question': SHORT, 'answer': BODY}], 'cta_title': SHORT,
                'cta_description': TEXT, 'cta_label': SHORT, 'cta_href': LINK},
    },
    'seo': {'title': SHORT, 'description': TEXT},
}


def _fail(path, message):
    raise ValidationError({path or 'content': message})


def _safe_url(value, image=False):
    if not value:
        return True
    decoded = value
    for _ in range(3):
        decoded = unquote(decoded)
    if any(ord(char) < 32 or ord(char) == 127 for char in decoded) or '\\' in decoded:
        return False
    if value != value.strip() or decoded.startswith('//'):
        return False
    try:
        parsed = urlsplit(value)
        if parsed.scheme:
            if parsed.scheme not in ({'http', 'https'} if image else {'https'}):
                return False
            return bool(parsed.hostname and not parsed.username and not parsed.password and parsed.port != 0)
        if not value.startswith('/') or parsed.netloc:
            return False
        if image:
            path = urlsplit(decoded).path
            return (path.startswith(('/images/', '/media/')) or path == '/placeholder-product.svg') and '..' not in path.split('/')
        return True
    except ValueError:
        return False


def _enamad(value, path):
    """Staff paste whatever eNAMAD gives them; only its two identifiers are kept, so no HTML ever reaches a page."""
    text = html.unescape(html.unescape(value)).strip()
    if not text:
        return ''
    found = re.search(r'https://trustseal\.enamad\.ir/(?:logo\.aspx)?\?id=(\d{1,12})&code=([A-Za-z0-9]{6,64})(?![A-Za-z0-9])', text, re.I)
    if not found:
        _fail(path, 'کد اینماد شناخته نشد. کدی را که سایت اینماد داده کامل بچسبانید؛ باید trustseal.enamad.ir داخلش باشد.')
    return f'https://trustseal.enamad.ir/?id={found[1]}&Code={found[2]}'


def _enamad_meta(value, path):
    text = html.unescape(value).strip()
    found = re.fullmatch(r'(\d{1,20})', text, re.ASCII) or re.search(r'''name=["']enamad["'][^>]*content=["'](\d{1,20})["']''', text, re.I | re.ASCII)
    if text and not found:
        _fail(path, 'عدد تأیید اینماد، یا خود متا تگ آن را وارد کنید.')
    return found[1] if found else ''


def _validate(value, schema, path=''):
    if isinstance(schema, dict):
        if not isinstance(value, dict):
            _fail(path, 'یک شیء معتبر وارد کنید.')
        unknown = set(value) - set(schema)
        missing = set(schema) - set(value)
        if unknown:
            _fail(path, 'فیلد ناشناخته: ' + ', '.join(sorted(unknown)))
        if missing:
            _fail(path, 'فیلد ضروری: ' + ', '.join(sorted(missing)))
        return {key: _validate(value[key], child, f'{path}.{key}'.strip('.')) for key, child in schema.items()}
    if isinstance(schema, list):
        maximum = 100 if path.endswith('.items') else 40
        if not isinstance(value, list) or len(value) > maximum:
            _fail(path, f'فهرست با حداکثر {maximum} مورد وارد کنید.')
        return [_validate(item, schema[0], f'{path}.{index}') for index, item in enumerate(value)]
    kind, maximum = schema
    if kind == 'bool':
        if type(value) is not bool:
            _fail(path, 'مقدار باید فعال یا غیرفعال باشد.')
    elif kind == 'amount':
        if type(value) is not int or not 0 < value <= maximum:
            _fail(path, 'مبلغ را به تومان و با عدد وارد کنید.')
    elif kind == 'version':
        if type(value) is not int or value != 1:
            _fail(path, 'فقط نسخه ۱ پشتیبانی می‌شود.')
    else:
        if not isinstance(value, str) or len(value) > maximum or '\x00' in value:
            _fail(path, f'متن با حداکثر {maximum} نویسه وارد کنید.')
        if kind in {'link', 'image'} and not _safe_url(value, image=kind == 'image'):
            _fail(path, 'نشانی مجاز نیست؛ مسیر داخلی یا نشانی امن معتبر وارد کنید.')
        if kind == 'enamad':
            return _enamad(value, path)
        if kind == 'enamad_meta':
            return _enamad_meta(value, path)
        if kind == 'icon' and value not in {'shield', 'truck', 'refresh', 'feather', 'package'}:
            _fail(path, 'آیکون معتبر انتخاب کنید.')
    return value


def _merge(default, override):
    if isinstance(default, dict) and isinstance(override, dict):
        result = copy.deepcopy(default)
        for key, value in override.items():
            result[key] = _merge(default[key], value) if key in default else value
        return result
    return copy.deepcopy(override)


def _drop_retired(payload):
    """Saved content from before the home page read the real categories still has this list."""
    home = payload.get('home')
    if isinstance(home, dict) and 'categories' in home:
        return {**payload, 'home': {key: value for key, value in home.items() if key != 'categories'}}
    return payload


def validate_content(payload):
    """Accept partial objects, require complete typed list entries, return full v1 content."""
    if not isinstance(payload, dict):
        _fail('', 'یک شیء معتبر وارد کنید.')
    return _validate(_merge(DEFAULT_CONTENT, _drop_retired(payload)), SCHEMA)


def published_content():
    stored = SiteSetting.objects.filter(key=SETTING_KEY).values_list('value', flat=True).first()
    try:
        return validate_content(stored if stored is not None else {})
    except ValidationError:
        # Generic legacy setting editors cannot bypass the publication whitelist.
        return copy.deepcopy(DEFAULT_CONTENT)
