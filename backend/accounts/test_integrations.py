from unittest.mock import Mock, patch

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .integrations import payment_config, sms_config
from .models import Integration, OTPVerification
from .utils import SmsError, deliver_code, deliver_text

URL = '/api/v1/auth/admin/integrations/'
MERCHANT = '6f1f0a2e-3c5b-4b7a-9f59-0f7f0d9b1c11'


def reply(body, status=200):
    return Mock(status_code=status, json=lambda: body)


@override_settings(DEBUG=False, SMS_PROVIDER='kavenegar', KAVENEGAR_API_KEY='', ZARINPAL_MERCHANT_ID='', ZARINPAL_SANDBOX=False,
                   PAYMENT_PROVIDER='zarinpal')
class IntegrationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.staff = get_user_model().objects.create_user(mobile='09120000001', email='a@example.test', password='right-password', is_staff=True)
        self.client = APIClient()
        self.client.force_authenticate(self.staff)

    def save(self, section, staff_password='right-password', /, **values):
        return self.client.patch(URL, {'section': section, 'password': staff_password, 'values': values}, format='json')

    def test_only_staff_with_the_password_can_change_a_connection(self):
        self.assertEqual(self.save('payment', 'wrong', provider='zarinpal', merchant_id=MERCHANT).status_code, 400)
        self.assertFalse(Integration.objects.exists())
        self.client.force_authenticate(get_user_model().objects.create_user(mobile='09120000000'))
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.assertEqual(self.save('payment').status_code, 403)
        self.assertEqual(self.client.post(f'{URL}sms/test/').status_code, 403)

    def test_password_guessing_is_limited(self):
        statuses = [self.save('payment', 'wrong').status_code for _ in range(11)]
        self.assertEqual(statuses[-1], 429)

    def test_keys_are_encrypted_and_never_sent_back(self):
        response = self.save('payment', provider='zarinpal', merchant_id=MERCHANT)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['payment']['ready'])
        self.assertEqual(response.data['payment']['merchant_id_hint'], '••••1c11')
        row = Integration.objects.get(name='payment')
        self.assertNotIn(MERCHANT, row.secrets + str(row.config) + str(self.client.get(URL).data))
        self.assertEqual(payment_config()['merchant_id'], MERCHANT)
        with override_settings(SECRET_KEY='another-key'):
            self.assertFalse(payment_config()['ready'])

    def test_live_shop_refuses_test_modes(self):
        for section, values in [('payment', {'provider': 'demo'}), ('payment', {'provider': 'zarinpal', 'sandbox': True, 'merchant_id': MERCHANT}),
                                ('payment', {'provider': 'zarinpal', 'merchant_id': 'short'}), ('sms', {'provider': 'console'}),
                                ('sms', {'provider': 'custom', 'url': 'http://a.example', 'api_key': 'k'}),
                                ('sms', {'provider': 'custom', 'url': 'https://127.0.0.1/x', 'api_key': 'k'}),
                                ('sms', {'provider': 'smsir', 'template': 'abc', 'api_key': 'k'}), ('sms', {'provider': 'smsir', 'template': '1'})]:
            self.assertEqual(self.save(section, **values).status_code, 400, values)

    def test_empty_key_keeps_the_stored_one_but_not_for_another_provider(self):
        self.save('sms', provider='kavenegar', api_key='secret-key-1', template='login')
        self.assertEqual(self.save('sms', provider='kavenegar', api_key='', template='enter').status_code, 200)
        self.assertEqual((sms_config()['api_key'], sms_config()['template']), ('secret-key-1', 'enter'))
        self.assertEqual(self.save('sms', provider='ghasedak', api_key='', template='x').status_code, 400)

    def send(self, answer, **values):
        self.assertEqual(self.save('sms', **values).status_code, 200)
        with patch('accounts.utils.requests.request', return_value=answer) as request:
            deliver_code('09121234567', '48213')
        return request.call_args

    def test_each_provider_gets_its_documented_request(self):
        call = self.send(reply({'return': {'status': 200}}), provider='kavenegar', api_key='K1', template='login')
        self.assertEqual(call.args[1], 'https://api.kavenegar.com/v1/K1/verify/lookup.json')
        self.assertEqual(call.kwargs['data'], {'receptor': '09121234567', 'token': '48213', 'template': 'login'})
        call = self.send(reply({'status': 1}), provider='smsir', api_key='K2', template='100', param='CODE')
        self.assertEqual(call.kwargs['headers'], {'x-api-key': 'K2'})
        self.assertEqual(call.kwargs['json'], {'mobile': '09121234567', 'templateId': 100, 'parameters': [{'name': 'CODE', 'value': '48213'}]})
        call = self.send(reply({'Value': '1234567890123456789'}), provider='melipayamak', username='u', api_key='K3', template='55')
        self.assertEqual(call.kwargs['data'], {'username': 'u', 'password': 'K3', 'text': '48213', 'to': '09121234567', 'bodyId': '55'})
        call = self.send(reply({'isSuccess': True}), provider='ghasedak', api_key='K4', template='login')
        self.assertEqual(call.kwargs['json']['inputs'], [{'param': 'Code', 'value': '48213'}])

    def test_refusal_and_outage_are_explained_without_leaking_the_key(self):
        self.save('sms', provider='kavenegar', api_key='very-secret', template='login')
        for effect, words in [([reply({'return': {'status': 418, 'message': 'اعتبار کافی نیست'}}, 418)], 'اعتبار کافی نیست'),
                              (requests.ConnectionError('https://api.kavenegar.com/v1/very-secret/'), 'وصل نشدیم')]:
            with patch('accounts.utils.requests.request', side_effect=effect), self.assertRaises(SmsError) as caught:
                deliver_code('09121234567', '1')
            self.assertIn(words, str(caught.exception))
            self.assertNotIn('very-secret', str(caught.exception))
        self.save('sms', provider='melipayamak', username='u', api_key='k', template='5', sender='5000')
        with patch('accounts.utils.requests.request', return_value=reply({'Value': '2'})), self.assertRaisesMessage(SmsError, 'اعتبار پنل'):
            deliver_text('09121234567', 'x')

    def test_customer_can_sign_in_once_sms_is_connected(self):
        send = lambda: self.client.post('/api/v1/auth/send-otp/', {'mobile': '09121234567'})
        self.assertEqual(send().status_code, 503)
        self.save('sms', provider='kavenegar', api_key='K', template='login')
        with patch('accounts.utils.requests.request', return_value=reply({'return': {'status': 200}})) as request:
            response = send()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertNotIn('development_code', response.data)
        self.assertEqual(request.call_args.kwargs['data']['token'], OTPVerification.objects.get().code)

    def test_connection_tests_report_what_happened(self):
        self.assertFalse(self.client.post(f'{URL}payment/test/').data['ok'])
        self.save('payment', provider='zarinpal', merchant_id=MERCHANT)
        with patch('payments.utils.requests.post', return_value=reply({'data': {}, 'errors': {'code': -11}})):
            self.assertIn('فعال نشده', self.client.post(f'{URL}payment/test/').data['message'])
        with patch('payments.utils.requests.post', return_value=reply({'data': {'code': 100, 'authority': 'A1'}, 'errors': []})):
            self.assertTrue(self.client.post(f'{URL}payment/test/').data['ok'])
        self.assertFalse(self.client.post(f'{URL}sms/test/', {'mobile': '09121234567'}).data['ok'])

    def test_installment_keys_are_guarded_like_the_others(self):
        keys = {'client_id': 'shop', 'client_secret': 'very-secret-1', 'username': 'user', 'password': 'very-secret-2', 'enabled': True}
        self.assertEqual(self.save('snapppay', 'wrong', **keys).status_code, 400)
        response = self.save('snapppay', **keys)
        self.assertEqual(response.status_code, 200, response.data)
        snapp, digi, torob = response.data['installments']
        self.assertEqual((snapp['ready'], digi['ready'], torob['ready']), (True, False, False))
        row = Integration.objects.get(name='snapppay')
        for secret in ('very-secret-1', 'very-secret-2'):
            self.assertNotIn(secret, row.secrets + str(row.config) + str(response.data))
        for bad in ({'base_url': 'https://evil.example'}, {'base_url': 'http://api.snapppay.ir'}, {'base_url': 'https://snapppay.ir.evil.example'}, {'base_url': 'https://a@api.snapppay.ir'},
                    {'base_url': 'http://127.0.0.1'}, {'min_amount': -1}, {'min_amount': 9, 'max_amount': 5}, {'max_amount': '5'}, {'client_id': ''}):
            cache.clear()
            self.assertEqual(self.save('snapppay', **{**keys, **bad}).status_code, 400, bad)
        self.assertEqual(self.save('elsewhere', **keys).status_code, 400)

    def test_installment_connection_can_be_tried(self):
        self.assertFalse(self.client.post(f'{URL}snapppay/test/').data['ok'])
        self.save('snapppay', client_id='c', client_secret='s', username='u', password='p')
        with patch('payments.installments.requests.request', return_value=reply({'error': 'unauthorized'}, 401)):
            self.assertFalse(self.client.post(f'{URL}snapppay/test/').data['ok'])
        with patch('payments.installments.requests.request', side_effect=requests.ConnectionError()):
            self.assertFalse(self.client.post(f'{URL}snapppay/test/').data['ok'])
        with patch('payments.installments.requests.request', side_effect=[reply({'access_token': 't'}), reply({'successful': True, 'response': {'eligible': True}})]):
            self.assertTrue(self.client.post(f'{URL}snapppay/test/').data['ok'])
