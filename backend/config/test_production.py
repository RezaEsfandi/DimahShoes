from django.test import TestCase, override_settings

from products.models import Category, Product, ProductImage


@override_settings(
    DEBUG=False, SECURE_SSL_REDIRECT=True,
    SECURE_PROXY_SSL_HEADER=('HTTP_X_FORWARDED_PROTO', 'https'),
    USE_X_FORWARDED_HOST=True, ALLOWED_HOSTS=['api.example.test'],
)
class ProductionProxyContractTests(TestCase):
    def setUp(self):
        category = Category.objects.create(name='Published', slug='published')
        self.product = Product.objects.create(name='Published shoe', slug='published-shoe',
            category=category, gender='unisex', age_group='toddler', base_price=100)
        ProductImage.objects.create(product=self.product, image='products/public.png', is_primary=True)

    def test_private_https_forwarding_preserves_public_media_origin(self):
        response = self.client.get('/api/v1/products/', HTTP_HOST='backend:8000',
            HTTP_X_FORWARDED_HOST='api.example.test', HTTP_X_FORWARDED_PROTO='https')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['results'][0]['primary_image']['image'],
                         'https://api.example.test/media/products/public.png')
        self.assertNotIn('backend:8000', str(response.data))

    def test_https_redirect_uses_public_host_and_invalid_forwarded_host_is_rejected(self):
        response = self.client.get('/api/v1/auth/storefront/', HTTP_HOST='backend:8000',
            HTTP_X_FORWARDED_HOST='api.example.test', HTTP_X_FORWARDED_PROTO='http')
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response['Location'], 'https://api.example.test/api/v1/auth/storefront/')
        invalid = self.client.get('/api/v1/products/', HTTP_HOST='backend:8000',
            HTTP_X_FORWARDED_HOST='untrusted.example.test', HTTP_X_FORWARDED_PROTO='https')
        self.assertEqual(invalid.status_code, 400)
