"""Repeatable verification for explicitly disposable production Compose projects."""
import base64
import json
import secrets
import subprocess
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from production import ROOT, require_verification_project, run, run_smoke

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGPkEpFjYGBgYmBgYGBgAAAC5gBAXKUgWwAAAABJRU5ErkJggg==')
TITLE = 'Production verification published banner'
PRODUCT = 'Production verification product'
SEO = 'Production verification product SEO'

FIXTURE = '''
import json, os, sys
from django.core.management import call_command
from accounts.models import SiteSetting
from accounts.storefront import validate_content, SETTING_KEY
from products.models import Category, Product, Size, Color, ProductVariant
values = json.load(sys.stdin)
os.environ.update(values)
call_command('bootstrap_production')
category, _ = Category.objects.get_or_create(slug='production-verification', defaults={'name': 'Verification'})
product, _ = Product.objects.get_or_create(slug='production-verification', defaults={
    'name': 'Production verification product', 'category': category, 'description': 'Disposable verification fixture',
    'gender': 'unisex', 'base_price': 123456,
    'meta_title': 'Production verification product SEO', 'is_featured': True})
size, _ = Size.objects.get_or_create(name='Verification size')
color, _ = Color.objects.get_or_create(name='Verification color', defaults={'hex_code': '#112233'})
ProductVariant.objects.get_or_create(product=product, size=size, color=color,
    defaults={'sku': 'PRODUCTION-VERIFICATION-ONLY', 'price': 123456, 'stock': 5})
content = validate_content({'home': {'hero': {'title': 'Production verification published banner'}},
                            'seo': {'title': 'Production verification storefront SEO'}})
SiteSetting.objects.update_or_create(key=SETTING_KEY, defaults={'value': content})
'''


def request(url, expected=200, data=None, token=None, raw=None, content_type=None, host=None):
    headers = {'User-Agent': 'production-verification/1.0'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if data is not None:
        raw = json.dumps(data).encode()
        headers['Content-Type'] = 'application/json'
    if content_type:
        headers['Content-Type'] = content_type
    if host:
        headers['Host'] = host
    req = Request(url, data=raw, headers=headers)
    try:
        with urlopen(req, timeout=20) as response:
            status, body = response.status, response.read()
    except HTTPError as exc:
        status, body = exc.code, exc.read()
    if status != expected:
        raise ValueError(f'Verification endpoint {urlsplit(url).path} returned HTTP {status}, expected {expected}')
    return body


def verify_stack(base, values, project):
    require_verification_project(project)
    # These checks must not send a real SMS or initiate a real payment.
    if any(values.get(key) for key in ('KAVENEGAR_API_KEY', 'GHASEDAK_API_KEY', 'SMS_API_KEY', 'ZARINPAL_MERCHANT_ID')):
        raise ValueError('Verification requires empty SMS/payment credentials in an isolated environment file')
    run(base + ['config', '--quiet'])
    run(base + ['up', '-d', '--build', '--wait', '--wait-timeout', '360'])
    identity = {'BOOTSTRAP_ADMIN_EMAIL': values.get('BOOTSTRAP_ADMIN_EMAIL') or 'verification@example.test',
                'BOOTSTRAP_ADMIN_MOBILE': values.get('BOOTSTRAP_ADMIN_MOBILE') or '09123456789',
                'BOOTSTRAP_ADMIN_PASSWORD': values.get('BOOTSTRAP_ADMIN_PASSWORD') or secrets.token_urlsafe(32)}
    run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'shell', '-c', FIXTURE],
        input=json.dumps(identity).encode(), stdout=subprocess.DEVNULL)
    run_smoke(values)
    api = 'http://127.0.0.1:' + values.get('BACKEND_HOST_PORT', '8000')
    store = 'http://127.0.0.1:' + values.get('FRONTEND_HOST_PORT', '3000')
    login = json.loads(request(api + '/api/v1/auth/admin/login/', data={
        'email': identity['BOOTSTRAP_ADMIN_EMAIL'], 'password': identity['BOOTSTRAP_ADMIN_PASSWORD']}))
    token = login['access']
    boundary = 'production-verification-' + secrets.token_hex(8)
    payload = ('--' + boundary + '\r\nContent-Disposition: form-data; name="image"; filename="fixture.png"\r\n'
               'Content-Type: image/png\r\n\r\n').encode() + PNG + ('\r\n--' + boundary + '--\r\n').encode()
    public_api = urlsplit(values['NEXT_PUBLIC_API_URL'])
    upload = json.loads(request(api + '/api/v1/auth/admin/storefront/assets/', expected=201,
                               token=token, raw=payload, content_type='multipart/form-data; boundary=' + boundary,
                               host=public_api.netloc))
    image_url = upload['url']
    if urlsplit(image_url).hostname != public_api.hostname or urlsplit(image_url).scheme != 'https':
        raise ValueError('API upload returned an incorrect public HTTPS media origin')
    request(api + urlsplit(image_url).path)
    content = json.loads(request(api + '/api/v1/auth/admin/storefront/', token=token))
    content['home']['hero']['image'] = image_url
    # Use PUT for publication.
    put = Request(api + '/api/v1/auth/admin/storefront/', data=json.dumps(content).encode(),
                  headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'}, method='PUT')
    with urlopen(put, timeout=20) as response:
        if response.status != 200:
            raise ValueError('Publication failed')
    # Attach the same re-encoded upload to the disposable product for public metadata verification.
    attach = "from products.models import Product,ProductImage; ProductImage.objects.get_or_create(product=Product.objects.get(slug='production-verification'), image=" + repr(urlsplit(image_url).path.removeprefix('/media/')) + ", defaults={'is_primary':True})"
    run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'shell', '-c', attach], stdout=subprocess.DEVNULL)
    request(api + '/static/admin/css/base.css')
    request(api + '/api/v1/auth/send-otp/', expected=503, data={'mobile': '09123456789'})
    request(api + '/api/v1/payments/initiate/', expected=503, token=token, data={})
    config = json.loads(request(api + '/api/v1/auth/store-config/'))
    if config.get('demo_mode'):
        raise ValueError('Production unexpectedly enables demo mode')
    home = request(store + '/').decode()
    product = request(store + '/products/production-verification').decode()
    sitemap = request(store + '/sitemap.xml').decode()
    for label, body, needle in (('published SSR banner', home, TITLE), ('product SSR metadata', product, SEO),
                                ('public product media', product, public_api.netloc),
                                ('sitemap product', sitemap, '/products/production-verification')):
        if needle not in body:
            raise ValueError(f'Production verification failed: {label}')
    for body in (home, product, sitemap):
        if re_private_origin(body):
            raise ValueError('Server-rendered document leaks a private backend origin')
    # Re-run migrations on the persistent database, then repeat readiness.
    run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'migrate', '--noinput'])
    request(api + '/readyz')
    from verify_runtime_auth import verify_database_auth
    verify_database_auth(base, project)
    # Leave the disposable published content at defaults for the independent
    # browser contracts; its uploaded asset/fixture product remain available.
    reset_content = "from accounts.models import SiteSetting; SiteSetting.objects.filter(key='storefront_content').delete()"
    run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'shell', '-c', reset_content], stdout=subprocess.DEVNULL)
    print('[OK] Staff authentication, image upload/public media, static, published SSR, product metadata, sitemap, persistent migrations and unavailable providers verified')


def re_private_origin(body):
    return any(origin in body for origin in ('http://backend:', 'https://backend:', 'http://api-gateway:', 'http://db:'))
