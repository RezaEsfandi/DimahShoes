from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from orders.models import Order, OrderItem
from products.models import Category, Color, Product, ProductVariant, Size
from .models import Review

User = get_user_model()


class ReviewApiTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(mobile='09125555555')
        category = Category.objects.create(name='Review Category', slug='review-category')
        product = Product.objects.create(
            name='Reviewed Product',
            slug='reviewed-product',
            category=category,
            description='Test',
            gender='unisex',
            age_group='toddler',
            base_price=100000,
        )
        size = Size.objects.create(name='Review Size')
        color = Color.objects.create(name='Review Color', hex_code='#123456')
        variant = ProductVariant.objects.create(
            product=product,
            size=size,
            color=color,
            sku='REVIEW-SKU',
            price=100000,
            stock=3,
        )
        order = Order.objects.create(
            user=self.user,
            order_number='REVIEW-ORDER',
            status='delivered',
            shipping_full_name='Buyer',
            shipping_mobile=self.user.mobile,
            shipping_province='Tehran',
            shipping_city='Tehran',
            shipping_address='Test',
            shipping_postal_code='1234567890',
            subtotal=100000,
            shipping_cost=0,
            total=100000,
        )
        OrderItem.objects.create(
            order=order,
            variant=variant,
            product_name=product.name,
            size_name=size.name,
            color_name=color.name,
            sku=variant.sku,
            price=variant.price,
            quantity=1,
        )
        self.product = product
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_delivered_customer_can_create_verified_review(self):
        response = self.client.post(
            '/api/v1/reviews/',
            {
                'product': self.product.id,
                'rating': 5,
                'quality_rating': 5,
                'value_rating': 4,
                'title': 'Great',
                'comment': 'Very good product',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 201)

        review = Review.objects.get(user=self.user, product=self.product)
        self.assertTrue(review.is_verified_purchase)
        self.assertFalse(review.is_approved)

    def test_my_reviews_exposes_product_metadata(self):
        Review.objects.create(
            user=self.user,
            product=self.product,
            rating=4,
            title='Good',
            comment='Good product',
        )

        response = self.client.get('/api/v1/reviews/my_reviews/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]['product_name'], self.product.name)
        self.assertEqual(response.data[0]['product_slug'], self.product.slug)


class ReviewModerationSecurityTest(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(mobile='09124440001')
        self.other = User.objects.create_user(mobile='09124440002')
        self.admin = User.objects.create_superuser(
            mobile='09124440003',
            email='review-admin@example.com',
            password='safe-password',
        )
        category = Category.objects.create(name='Moderation', slug='moderation')
        self.product = Product.objects.create(
            name='Moderated Product',
            slug='moderated-product',
            category=category,
            description='Test',
            gender='unisex',
            age_group='toddler',
            base_price=100000,
        )
        self.review = Review.objects.create(
            user=self.owner,
            product=self.product,
            rating=4,
            title='Original',
            comment='Original review',
            is_approved=True,
        )
        self.client = APIClient()

    def test_other_user_cannot_edit_review(self):
        self.client.force_authenticate(self.other)
        response = self.client.patch(
            f'/api/v1/reviews/{self.review.id}/',
            {'title': 'Changed'},
            format='json',
        )
        self.assertEqual(response.status_code, 403)

    def test_admin_can_reject_and_approve_review(self):
        self.client.force_authenticate(self.admin)
        rejected = self.client.post(f'/api/v1/admin/reviews/{self.review.id}/reject/')
        self.assertEqual(rejected.status_code, 200)
        self.review.refresh_from_db()
        self.assertFalse(self.review.is_approved)

        approved = self.client.post(f'/api/v1/admin/reviews/{self.review.id}/approve/')
        self.assertEqual(approved.status_code, 200)
        self.review.refresh_from_db()
        self.assertTrue(self.review.is_approved)


class ReviewPrivacyTest(ReviewApiTest):
    def approved(self):
        self.user.full_name, self.user.email = 'سارا', 'private@example.com'
        self.user.save()
        return Review.objects.create(user=self.user, product=self.product, rating=5, title='t', comment='c', is_approved=True)

    def test_public_reviews_never_expose_contact_details(self):
        self.approved()
        body = APIClient().get('/api/v1/reviews/', {'product': self.product.pk}).content.decode()
        self.assertIn('سارا', body)
        for secret in (self.user.mobile, 'private@example.com', 'mobile', 'email'):
            self.assertNotIn(secret, body)

    def test_editing_an_approved_review_sends_it_back_to_moderation(self):
        review = self.approved()
        self.client.force_authenticate(self.user)
        response = self.client.patch(f'/api/v1/reviews/{review.pk}/', {'comment': 'edited', 'product': 999}, format='json')
        self.assertEqual(response.status_code, 200)
        review.refresh_from_db()
        self.assertFalse(review.is_approved)
        self.assertEqual(review.product_id, self.product.pk)

    def test_helpful_mark_toggles(self):
        review = self.approved()
        self.client.force_authenticate(User.objects.create_user(mobile='09126666666'))
        for expected in (1, 0):
            self.assertEqual(self.client.post(f'/api/v1/reviews/{review.pk}/mark_helpful/').status_code, 200)
            review.refresh_from_db()
            self.assertEqual(review.helpful_count, expected)
