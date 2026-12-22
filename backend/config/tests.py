from unittest.mock import patch

from django.db import OperationalError
from django.test import Client, TestCase


class HealthEndpointTest(TestCase):
    def setUp(self):
        self.client = Client()

    def test_liveness_endpoint(self):
        response = self.client.get('/healthz')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'status': 'ok'})

    def test_readiness_endpoint_checks_database(self):
        response = self.client.get('/readyz')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['database'], 'ok')

    @patch('config.urls.connection.cursor')
    def test_readiness_returns_503_when_database_is_unavailable(self, cursor):
        cursor.side_effect = OperationalError('database unavailable')
        response = self.client.get('/readyz')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['database'], 'error')
