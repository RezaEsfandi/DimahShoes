from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient


class CacheAvailabilityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.raise_request_exception = False

    def test_anonymous_requests_fail_closed_with_503_when_shared_throttling_is_unavailable(self):
        with patch('rest_framework.throttling.SimpleRateThrottle.cache.get', side_effect=ConnectionError('offline')):
            response = self.client.get('/api/v1/products/')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('offline', str(response.data))

    def test_authenticated_requests_fail_closed_with_503_when_shared_throttling_is_unavailable(self):
        user = get_user_model().objects.create_user(mobile='09120000987')
        self.client.force_authenticate(user)
        with patch('rest_framework.throttling.SimpleRateThrottle.cache.get', side_effect=ConnectionError('offline')):
            response = self.client.get('/api/v1/products/')
        self.assertEqual(response.status_code, 503)

    @override_settings(CACHE_URL='redis://cache.test:6379/1')
    def test_readiness_reports_cache_failure_without_connection_details(self):
        with patch('django.core.cache.cache.get', side_effect=ConnectionError('private-redis-endpoint')):
            response = self.client.get('/readyz')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {'status': 'unavailable', 'database': 'ok', 'cache': 'error'})

    @override_settings(CACHE_URL='redis://cache.test:6379/1')
    def test_readiness_accepts_successful_cache_round_trip_without_existing_key(self):
        with patch('django.core.cache.cache.get', return_value=None):
            response = self.client.get('/readyz')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['cache'], 'ok')
