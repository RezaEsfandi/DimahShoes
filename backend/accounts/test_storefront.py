import io
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from .models import SiteSetting
from .storefront import DEFAULT_CONTENT


class StorefrontContentTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = get_user_model().objects.create_user('09121001001', is_staff=True)
        self.customer = get_user_model().objects.create_user('09121001002')
        self.public_url = '/api/v1/auth/storefront/'
        self.admin_url = '/api/v1/auth/admin/storefront/'
        self.upload_url = self.admin_url + 'assets/'

    def test_public_defaults_are_complete_and_do_not_publish_other_settings(self):
        SiteSetting.objects.create(key='sms_api_key', value='secret-token')
        response = self.client.get(self.public_url)
        self.assertEqual(response.status_code, 200)
        content = response.json()
        self.assertEqual(content['version'], 1)
        self.assertEqual(content['home']['hero']['title'], DEFAULT_CONTENT['home']['hero']['title'])
        self.assertTrue(content['pages']['shipping']['sections'])
        self.assertNotIn('secret-token', str(content))

    def test_non_staff_cannot_read_write_or_upload_admin_content(self):
        for user in (None, self.customer):
            self.client.force_authenticate(user)
            self.assertIn(self.client.get(self.admin_url).status_code, (401, 403))
            self.assertIn(self.client.put(self.admin_url, {}, format='json').status_code, (401, 403))
            self.assertIn(self.client.post(self.upload_url, {}).status_code, (401, 403))
        self.assertFalse(SiteSetting.objects.filter(key='storefront_content').exists())

    def test_staff_partial_write_persists_complete_public_object(self):
        self.client.force_authenticate(self.admin)
        response = self.client.put(self.admin_url, {'brand': {'name': 'فروشگاه تازه'},
            'service_navigation': [{'label': 'تماس ویژه', 'href': '/contact', 'enabled': True}],
            'footer': {'customer_title': 'خدمات تازه', 'credit_text': 'متن پایانی تازه'}, 'navigation': [
            {'label': 'جدید', 'href': '/products?sort=newest', 'enabled': True, 'accent': False},
        ]}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['brand']['name'], 'فروشگاه تازه')
        self.assertEqual(response.data['service_navigation'][0]['label'], 'تماس ویژه')
        self.assertEqual(response.data['footer']['customer_title'], 'خدمات تازه')
        self.assertIn('hero', response.data['home'])
        self.assertEqual(SiteSetting.objects.get(key='storefront_content').value, response.data)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.public_url).json(), response.data)

    def test_unsafe_unknown_and_mistyped_content_is_rejected_without_overwrite(self):
        self.client.force_authenticate(self.admin)
        self.client.put(self.admin_url, {'brand': {'name': 'نسخه سالم'}}, format='json')
        payloads = [
            {'api_key': 'secret'}, {'brand': {'api_key': 'secret'}},
            {'announcement': {'href': 'javascript:alert(1)'}},
            {'announcement': {'href': '//evil.test/path'}},
            {'announcement': {'href': '/\\evil.test/path'}},
            {'announcement': {'href': 'http://unsafe.test/'}},
            {'brand': {'logo': 'data:image/svg+xml,<svg></svg>'}},
            {'brand': {'logo': '/admin/index.html'}},
            {'home': {'hero': {'enabled': 'false'}}},
            {'version': 2}, {'version': True}, {'brand': {'name': 123}},
            {'benefits': [{'title': 'x', 'description': '', 'enabled': True, 'icon': 'script'}]},
            {'navigation': [{'label': 'x', 'href': '/products', 'unknown': 'secret'}]},
            {'navigation': [{}] * 41}, {'brand': {'name': 'x' * 301}},
        ]
        for payload in payloads:
            with self.subTest(payload=payload):
                response = self.client.put(self.admin_url, payload, format='json')
                self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(self.client.get(self.public_url).data['brand']['name'], 'نسخه سالم')

    def test_untrusted_stored_data_falls_back_to_safe_defaults(self):
        SiteSetting.objects.create(key='storefront_content', value={
            'brand': {'name': 'نام قدیمی', 'api_key': 'leak'},
            'announcement': {'href': 'javascript:alert(1)'},
        })
        response = self.client.get(self.public_url)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('leak', str(response.data))
        self.assertNotIn('javascript:', str(response.data))

    def test_valid_stored_partial_data_merges_defaults(self):
        SiteSetting.objects.create(key='storefront_content', value={'brand': {'name': 'نام قدیمی'}})
        response = self.client.get(self.public_url)
        self.assertEqual(response.data['brand']['name'], 'نام قدیمی')
        self.assertIn('title', response.data['pages']['faq'])

    def test_content_saved_with_the_retired_category_cards_keeps_every_other_edit(self):
        SiteSetting.objects.create(key='storefront_content', value={
            'brand': {'name': 'نام من'}, 'home': {'categories': [{'title': 'قدیمی'}], 'categories_title': 'عنوان من'}})
        data = self.client.get(self.public_url).data
        self.assertEqual(data['brand']['name'], 'نام من')
        self.assertEqual(data['home']['categories_title'], 'عنوان من')
        self.assertNotIn('categories', data['home'])

    def test_theme_accepts_only_readable_colours_and_known_fonts(self):
        self.client.force_authenticate(self.admin)
        save = lambda **theme: self.client.put(self.admin_url, {'theme': theme}, format='json')
        self.assertEqual(save(primary='#1F4A3A', heading_font='kufi').status_code, 200)
        theme = self.client.get(self.public_url).data['theme']
        self.assertEqual((theme['primary'], theme['heading_font'], theme['accent']), ('#1f4a3a', 'kufi', '#c8ad7c'))
        for bad in ({'primary': '#ffee00'}, {'sale': '#ff9999'}, {'dark': '#cccccc'}, {'accent': '#3a2a20'}, {'primary': 'red'}, {'primary': '#5e1a27;}'},
                    {'primary': 5}, {'heading_font': 'comic'}, {'heading_font': ['kufi']}, {'body_font': "x'; }"}, {'body_font': 'naskh'}):
            self.assertEqual(save(**bad).status_code, 400, bad)

    def test_home_sections_can_be_reordered_and_none_is_lost(self):
        self.client.force_authenticate(self.admin)
        save = lambda order: self.client.put(self.admin_url, {'home': {'order': order}}, format='json')
        self.assertEqual(save(['story', 'hero']).status_code, 200)
        order = self.client.get(self.public_url).data['home']['order']
        self.assertEqual(order[:2], ['story', 'hero'])
        self.assertEqual(sorted(order), sorted(DEFAULT_CONTENT['home']['order']))
        for bad in (['hero', 'hero'], ['nope'], 'hero', [1], [['hero']]):
            self.assertEqual(save(bad).status_code, 400, bad)

    def test_enamad_code_is_reduced_to_its_two_identifiers(self):
        self.client.force_authenticate(self.admin)
        save = lambda **footer: self.client.put(self.admin_url, {'footer': footer}, format='json')
        clean = 'https://trustseal.enamad.ir/?id=12345&Code=AbC123xyz789'
        pasted = ("<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=12345&Code=AbC123xyz789'><img referrerpolicy='origin' "
                  "src='https://trustseal.enamad.ir/logo.aspx?id=12345&Code=AbC123xyz789' alt='' style='cursor:pointer' code='AbC123xyz789' onerror='alert(1)'></a>")
        for given in (pasted, pasted.replace('&', '&amp;'), clean):
            self.assertEqual(save(enamad=given).status_code, 200, given)
            self.assertEqual(self.client.get(self.public_url).data['footer']['enamad'], clean)
        for given in ('<script>alert(1)</script>', 'https://evil.example/?id=1&Code=AbC123xyz', 'https://trustseal.enamad.ir.evil.example/?id=1&Code=AbC123xyz',
                      'http://trustseal.enamad.ir/?id=1&Code=AbC123xyz', 'https://trustseal.enamad.ir/?id=1'):
            self.assertEqual(save(enamad=given).status_code, 400, given)
        for given, kept in (('<meta name="enamad" content="998877" />', '998877'), ('998877', '998877'), ('', '')):
            self.assertEqual(save(enamad_meta=given).status_code, 200, given)
            self.assertEqual(self.client.get(self.public_url).data['footer']['enamad_meta'], kept)
        self.assertEqual(save(enamad_meta='"><script>').status_code, 400)

    def test_staff_can_control_home_headings_copyright_and_automatic_navigation(self):
        self.client.force_authenticate(self.admin)
        response = self.client.put(self.admin_url, {
            'navigation_auto_categories': True,
            'home': {'categories_title': 'همه دسته‌ها', 'categories_subtitle': 'انتخاب شما',
                     'benefits_title': 'همراه خرید', 'benefits_subtitle': 'خدمات ما'},
            'footer': {'copyright': 'حقوق فروشگاه'},
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        public = self.client.get(self.public_url).data
        self.assertTrue(public['navigation_auto_categories'])
        self.assertEqual(public['home']['categories_title'], 'همه دسته‌ها')
        self.assertEqual(public['footer']['copyright'], 'حقوق فروشگاه')

    def test_reserved_content_is_hidden_and_cannot_be_changed_in_generic_settings(self):
        reserved = SiteSetting.objects.create(key='storefront_content', value={'brand': {'name': 'حفظ شود'}})
        regular = SiteSetting.objects.create(key='ordinary_setting', value={'value': 1})
        self.client.force_authenticate(self.admin)
        listing = self.client.get('/api/v1/auth/admin/settings/').data
        rows = listing.get('results', []) if isinstance(listing, dict) else listing
        self.assertEqual([row['key'] for row in rows], ['ordinary_setting'])
        requests = [
            ('post', '/api/v1/auth/admin/settings/', {'key': 'storefront_content', 'value': {}}),
            ('post', '/api/v1/auth/admin/settings/', {'key': ' storefront_content ', 'value': {}}),
            ('patch', f'/api/v1/auth/admin/settings/{regular.pk}/', {'key': 'storefront_content'}),
            ('patch', f'/api/v1/auth/admin/settings/{reserved.pk}/', {'key': 'renamed', 'value': {}}),
            ('delete', f'/api/v1/auth/admin/settings/{reserved.pk}/', {}),
        ]
        for method, url, payload in requests:
            with self.subTest(method=method, url=url):
                response = getattr(self.client, method)(url, payload, format='json')
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn('/site-content', str(response.data))
        reserved.refresh_from_db()
        self.assertEqual(reserved.key, 'storefront_content')
        self.assertEqual(reserved.value['brand']['name'], 'حفظ شود')

    def test_upload_validates_raster_and_uses_generated_name(self):
        self.client.force_authenticate(self.admin)
        with tempfile.TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            buffer = io.BytesIO()
            Image.new('RGB', (20, 20), 'red').save(buffer, format='PNG')
            response = self.client.post(self.upload_url, {
                'image': SimpleUploadedFile('../../script.html', buffer.getvalue(), content_type='text/html'),
            }, format='multipart')
            self.assertEqual(response.status_code, 201, response.data)
            self.assertTrue(response.data['url'].startswith('http://testserver/media/storefront/'))
            self.assertTrue(response.data['url'].endswith('.png'))
            self.assertNotIn('script', response.data['url'])
            self.assertEqual(len(list(Path(directory).glob('storefront/*'))), 1)
            invalid = self.client.post(self.upload_url, {
                'image': SimpleUploadedFile('image.svg', b'<svg><script/></svg>', content_type='image/svg+xml'),
            }, format='multipart')
            self.assertEqual(invalid.status_code, 400)
            oversized = self.client.post(self.upload_url, {
                'image': SimpleUploadedFile('huge.png', b'x' * (5 * 1024 * 1024 + 1), content_type='image/png'),
            }, format='multipart')
            self.assertEqual(oversized.status_code, 400)
            self.assertEqual(len(list(Path(directory).glob('storefront/*'))), 1)
