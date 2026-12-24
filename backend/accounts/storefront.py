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
SECTIONS = ('hero', 'departments', 'best_sellers', 'seasonal', 'size', 'story', 'testimonials', 'benefits')
LINK_ITEM = {'label': SHORT, 'href': LINK}
BANNER = {'enabled': BOOL, 'eyebrow': SHORT, 'title': SHORT, 'description': TEXT, 'image': IMAGE,
          'cta_label': SHORT, 'cta_href': LINK}
PAGE = {'enabled': BOOL, 'title': SHORT, 'eyebrow': SHORT, 'description': TEXT, 'image': IMAGE,
        'sections': [{'title': SHORT, 'body': BODY}], 'cta_label': SHORT, 'cta_href': LINK}
SCHEMA = {
    'version': ('version', None),
    'brand': {'name': SHORT, 'tagline': SHORT, 'description': TEXT, 'logo': IMAGE, 'logo_alt': SHORT},
    'theme': {'primary': ('colour', 'white'), 'sale': ('colour', 'white'), 'dark': ('colour', 'white'), 'accent': ('colour', 'dark'),
              'heading_font': ('choice', ('markazi', 'vazirmatn', 'estedad', 'naskh', 'kufi', 'lalezar')),
              'body_font': ('choice', ('vazirmatn', 'estedad'))},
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
        'order': ('order', SECTIONS), 'categories_enabled': BOOL, 'size_enabled': BOOL,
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


def contrast(first, second):
    """WCAG contrast ratio of two #rrggbb colours."""
    def light(colour):
        parts = [int(colour[at:at + 2], 16) / 255 for at in (1, 3, 5)]
        parts = [part / 12.92 if part <= 0.03928 else ((part + 0.055) / 1.055) ** 2.4 for part in parts]
        return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]
    high, low = sorted((light(first), light(second)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def _colour(value, path):
    if not isinstance(value, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', value, re.ASCII):
        _fail(path, 'رنگ را مثل #5e1a27 وارد کنید.')
    return value.lower()


def _check_theme(content):
    """White text sits on the first three colours and dark text on the accent, so each pair has to stay readable."""
    theme = content['theme']
    for key in ('primary', 'sale', 'dark'):
        if contrast(theme[key], '#ffffff') < 4.5:
            _fail(f'theme.{key}', 'این رنگ خیلی روشن است و نوشته رویش خوانده نمی‌شود. تیره‌ترش کنید.')
    if contrast(theme['accent'], theme['dark']) < 4.5:
        _fail('theme.accent', 'رنگ دوم با نوشتهٔ تیره خوانا نیست. روشن‌ترش کنید.')
    return content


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
    if kind == 'colour':
        return _colour(value, path)
    if kind == 'choice':
        if value not in maximum:
            _fail(path, 'یکی از گزینه‌های فهرست را انتخاب کنید.')
        return value
    if kind == 'order':
        # A section added to the shop later joins the end of an order saved before it existed.
        if not isinstance(value, list) or len(set(map(str, value))) != len(value) or not set(map(str, value)) <= set(maximum):
            _fail(path, 'ترتیب بخش‌ها معتبر نیست.')
        return value + [name for name in maximum if name not in value]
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
    return _check_theme(_validate(_merge(DEFAULT_CONTENT, _drop_retired(payload)), SCHEMA))


def published_content():
    stored = SiteSetting.objects.filter(key=SETTING_KEY).values_list('value', flat=True).first()
    try:
        return validate_content(stored if stored is not None else {})
    except ValidationError:
        # Generic legacy setting editors cannot bypass the publication whitelist.
        return copy.deepcopy(DEFAULT_CONTENT)
