import logging
from functools import partial

from rest_framework import status, generics, permissions, filters
from rest_framework.response import Response
from rest_framework.views import APIView
from django.contrib.auth import get_user_model
from django.conf import settings
from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce
from django.db.models import DecimalField, Value
from django.db import transaction
from django.core.validators import validate_email
from django.core.exceptions import ValidationError as DjangoValidationError
from .models import OTPVerification, Address, NewsletterSubscriber, ContactMessage, SiteSetting
from .serializers import (
    SendOTPSerializer, VerifyOTPSerializer, UserSerializer,
    UserProfileSerializer, AddressSerializer,
    AdminCustomerSerializer, NewsletterSubscriberSerializer,
    ContactMessageSerializer, AdminContactMessageSerializer, SiteSettingSerializer
)
from . import sessions
from .integrations import INSTALLMENTS, describe, save_installment, installment_config, payment_config, save_payment, save_sms, sms_config
from .utils import SmsError, deliver_code, send_code
from .auth_limits import (client_address, require_rate, require_resend_cooldown,
                          admin_identity, require_admin_budget, clear_admin_failures)

User = get_user_model()
logger = logging.getLogger(__name__)


class AdminLoginView(APIView):
    """Authenticate an existing active staff user with email and password."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = []

    def post(self, request):
        if not hasattr(request.data, 'get'):
            return Response({'error': 'Email and password are required'}, status=400)
        email = request.data.get('email')
        password = request.data.get('password')
        if not isinstance(email, str) or not isinstance(password, str):
            return Response({'error': 'Email and password must be strings'}, status=400)
        email = email.strip()

        if not email or not password or len(email) > 254 or len(password) > 1024:
            return Response(
                {'error': 'Email and password are required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({'error': 'A valid email address is required'}, status=400)

        require_rate('admin-ip', client_address(request), settings.AUTH_ADMIN_IP_LIMIT, settings.AUTH_ADMIN_IP_WINDOW)
        identity = admin_identity(request, email)
        require_admin_budget(identity)
        user = User.objects.filter(
            email__iexact=email,
            is_staff=True,
            is_active=True,
        ).first()

        # Keep the error deliberately generic to avoid account enumeration.
        if user is None:
            User().set_password(password)
        if user is None or not user.check_password(password):
            require_rate('admin-failure', identity, settings.AUTH_ADMIN_FAILURE_LIMIT, settings.AUTH_ADMIN_FAILURE_WINDOW)
            return Response(
                {'error': 'Invalid credentials'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        clear_admin_failures(identity)
        refresh = sessions.issue(user, sessions.ADMIN)
        return sessions.attach(Response({
            'access': str(refresh.access_token),
            'user': sessions.staff_payload(user),
        }), refresh, sessions.ADMIN)


class SendOTPView(APIView):
    """Send OTP code to mobile number"""
    permission_classes = [permissions.AllowAny]
    throttle_classes = []
    
    def post(self, request):
        sms = sms_config()
        if not sms['ready']:
            return Response({'error': 'ورود با پیامک هنوز راه نیفتاده است. کمی بعد سر بزنید.'}, status=503)
        require_rate('send-ip', client_address(request), settings.AUTH_SEND_IP_LIMIT, settings.AUTH_SEND_IP_WINDOW)
        serializer = SendOTPSerializer(data=request.data)
        if serializer.is_valid():
            mobile = serializer.validated_data['mobile']
            require_resend_cooldown(mobile)
            
            # Create OTP
            otp = OTPVerification.create_otp(mobile)
            
            # Send SMS
            sms_sent = send_code(mobile, otp.code)
            
            if not sms_sent:
                return Response(
                    {'error': 'پیامک فرستاده نشد. یک دقیقه بعد دوباره امتحان کنید.'},
                    status=status.HTTP_502_BAD_GATEWAY
                )
            
            data = {
                'message': 'OTP sent successfully',
                'expires_in': 120  # seconds
            }
            if settings.DEBUG and sms['provider'] == 'console':
                data['development_code'] = otp.code
            return Response(data)
        
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class StoreConfigView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from orders.models import ShippingMethod
        thresholds = list(ShippingMethod.objects.filter(is_active=True, free_shipping_threshold__isnull=False)
                          .values_list('free_shipping_threshold', flat=True))
        return Response({'project_id': settings.STORE_PROFILE['id'],
                         'demo_mode': settings.DEBUG and payment_config()['provider'] == 'demo',
                         'free_shipping_from': min(thresholds) if thresholds else None})


class VerifyOTPView(APIView):
    """Verify OTP and login/register user"""
    permission_classes = [permissions.AllowAny]
    throttle_classes = []
    
    def post(self, request):
        require_rate('verify-ip', client_address(request), settings.AUTH_VERIFY_IP_LIMIT, settings.AUTH_VERIFY_IP_WINDOW)
        serializer = VerifyOTPSerializer(data=request.data)
        if serializer.is_valid():
            mobile = serializer.validated_data['mobile']
            with transaction.atomic():
                otp = OTPVerification.objects.filter(mobile=mobile, is_verified=False).order_by('-created_at', '-pk').first()
                if otp is None or not otp.claim(serializer.validated_data['code']):
                    return Response({'error': 'Invalid OTP code'}, status=400)
                user = User.objects.select_for_update().filter(mobile=mobile).first()
                if user is not None and not user.is_active:
                    return Response({'error': 'Invalid OTP code'}, status=400)
                created = user is None
                if user is None:
                    user, created = User.objects.get_or_create(mobile=mobile, defaults={'is_active': True})
                if not user.is_active:
                    return Response({'error': 'Invalid OTP code'}, status=400)
                refresh = sessions.issue(user, sessions.CUSTOMER)
                return sessions.attach(Response({
                    'message': 'Account created successfully' if created else 'Login successful',
                    'is_new_user': created,
                    'access': str(refresh.access_token),
                    'user': UserSerializer(user, context={'request': request}).data,
                }), refresh, sessions.CUSTOMER)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserProfileView(generics.RetrieveUpdateAPIView):
    """Get and update user profile"""
    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_object(self):
        return self.request.user


class AddressListCreateView(generics.ListCreateAPIView):
    """List and create user addresses"""
    serializer_class = AddressSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class AddressDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Get, update and delete address"""
    serializer_class = AddressSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        return Address.objects.filter(user=self.request.user)


class NewsletterSubscribeView(generics.CreateAPIView):
    serializer_class = NewsletterSubscriberSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        require_rate('newsletter', client_address(request), settings.FORM_IP_LIMIT, settings.FORM_IP_WINDOW)
        email = request.data.get('email') if hasattr(request.data, 'get') else None
        if not isinstance(email, str):
            return Response({'email': ['A valid email address is required.']}, status=400)
        email = email.strip().lower()
        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({'email': ['A valid email address is required.']}, status=400)
        # Same answer for new and existing addresses: the list is not enumerable.
        subscriber, created = NewsletterSubscriber.objects.get_or_create(email=email)
        if not created and not subscriber.is_active:
            subscriber.is_active = True
            subscriber.save(update_fields=['is_active'])
        return Response({'message': 'Subscribed successfully', 'email': email}, status=status.HTTP_201_CREATED)


class ContactMessageCreateView(generics.CreateAPIView):
    queryset = ContactMessage.objects.all()
    serializer_class = ContactMessageSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        require_rate('contact', client_address(request), settings.FORM_IP_LIMIT, settings.FORM_IP_WINDOW)
        return super().create(request, *args, **kwargs)


class AdminCustomerListView(generics.ListAPIView):
    serializer_class = AdminCustomerSerializer
    permission_classes = [permissions.IsAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['mobile', 'full_name', 'email']
    ordering_fields = ['created_at', 'full_name', 'mobile']
    ordering = ['-created_at']

    def get_queryset(self):
        return (
            User.objects.filter(is_staff=False)
            .annotate(
                orders_count=Count('orders', distinct=True),
                total_spent=Coalesce(
                    Sum(
                        'orders__total',
                        filter=Q(orders__status__in=['paid', 'processing', 'shipped', 'delivered']),
                    ),
                    Value(0),
                    output_field=DecimalField(max_digits=12, decimal_places=0),
                ),
            )
        )


class AdminCustomerDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = AdminCustomerSerializer
    permission_classes = [permissions.IsAdminUser]
    http_method_names = ['get', 'patch', 'head', 'options']

    def get_queryset(self):
        return (
            User.objects.filter(is_staff=False)
            .annotate(
                orders_count=Count('orders', distinct=True),
                total_spent=Coalesce(
                    Sum(
                        'orders__total',
                        filter=Q(orders__status__in=['paid', 'processing', 'shipped', 'delivered']),
                    ),
                    Value(0),
                    output_field=DecimalField(max_digits=12, decimal_places=0),
                ),
            )
        )


class AdminContactMessageListView(generics.ListAPIView):
    queryset = ContactMessage.objects.all()
    serializer_class = AdminContactMessageSerializer
    permission_classes = [permissions.IsAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'email', 'mobile', 'subject', 'message']
    ordering_fields = ['created_at', 'is_read']
    ordering = ['-created_at']


class AdminSubscriberListView(generics.ListAPIView):
    from .serializers import AdminNewsletterSubscriberSerializer
    queryset = NewsletterSubscriber.objects.all()
    serializer_class = AdminNewsletterSubscriberSerializer
    permission_classes = [permissions.IsAdminUser]
    filter_backends = [filters.SearchFilter]
    search_fields = ['email']


class AdminSubscriberDetailView(generics.RetrieveUpdateAPIView):
    from .serializers import AdminNewsletterSubscriberSerializer
    queryset = NewsletterSubscriber.objects.all()
    serializer_class = AdminNewsletterSubscriberSerializer
    permission_classes = [permissions.IsAdminUser]
    http_method_names = ['get', 'patch', 'head', 'options']


class AdminContactMessageDetailView(generics.RetrieveUpdateAPIView):
    queryset = ContactMessage.objects.all()
    serializer_class = AdminContactMessageSerializer
    permission_classes = [permissions.IsAdminUser]
    http_method_names = ['get', 'patch', 'head', 'options']


class AdminSiteSettingListCreateView(generics.ListCreateAPIView):
    queryset = SiteSetting.objects.exclude(key='storefront_content')
    serializer_class = SiteSettingSerializer
    permission_classes = [permissions.IsAdminUser]


class AdminSiteSettingDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = SiteSetting.objects.all()
    serializer_class = SiteSettingSerializer
    permission_classes = [permissions.IsAdminUser]

    def get_object(self):
        instance = super().get_object()
        if instance.key == 'storefront_content':
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'detail': 'برای محتوای منتشرشده از ویرایشگر اختصاصی /site-content استفاده کنید.'})
        return instance


class AdminLogTailView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        try:
            limit = max(1, min(int(request.query_params.get('limit', 200)), 200))
        except (TypeError, ValueError):
            limit = 200

        log_path = settings.BASE_DIR / 'logs' / 'django.log'
        if not log_path.exists():
            return Response({'lines': []})

        with log_path.open('r', encoding='utf-8', errors='replace') as handle:
            lines = handle.readlines()[-limit:]

        return Response({'lines': [line.rstrip('\n') for line in lines]})


class AdminIntegrationsView(APIView):
    """SMS and payment connections. Changing one can redirect customers' money, so it asks for the password again."""
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        return Response(describe())

    def patch(self, request):
        require_rate('integration-password', request.user.pk, 10, 900)
        password = request.data.get('password')
        if not isinstance(password, str) or not request.user.check_password(password):
            return Response({'password': ['رمز عبور درست نیست.']}, status=400)
        section = request.data.get('section')
        save = {'sms': save_sms, 'payment': save_payment, **{slug: partial(save_installment, slug) for slug in INSTALLMENTS}}.get(section) if isinstance(section, str) else None
        values = request.data.get('values')
        if save is None or not isinstance(values, dict):
            return Response({'section': ['بخش معتبر نیست.']}, status=400)
        save(values)
        logger.warning('Staff user %s changed the %s connection', request.user.pk, request.data['section'])
        return Response(describe())


class AdminIntegrationTestView(APIView):
    """Try the stored connection for real: one code to a chosen phone, or one unpaid request to the gateway."""
    permission_classes = [permissions.IsAdminUser]

    def post(self, request, section):
        require_rate('integration-test', request.user.pk, 10, 900)
        if section == 'sms':
            serializer = SendOTPSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            try:
                deliver_code(serializer.validated_data['mobile'], OTPVerification.generate_code())
            except SmsError as error:
                return Response({'ok': False, 'message': str(error)})
            simulated = sms_config()['provider'] == 'console'
            return Response({'ok': True, 'message': 'حالت آزمایشی روشن است و پیامکی فرستاده نشد.' if simulated else 'سرویس پیامک پذیرفت. اگر تا یک دقیقه نرسید، گزارش ارسال را در پنل پیامک ببینید.'})
        from payments.utils import GatewayUnavailable, initiate_zarinpal_payment
        if section in INSTALLMENTS:
            from payments.installments import Refused, provider
            if not installment_config(section)['complete']:
                return Response({'ok': False, 'message': 'اول هر چهار کلید را ذخیره کنید.'})
            try:
                provider(section).check()
            except Refused as error:
                return Response({'ok': False, 'message': str(error)})
            except GatewayUnavailable:
                return Response({'ok': False, 'message': 'جواب نداد. نشانی سرویس را بررسی کنید و بپرسید آی‌پی سرور شما را ثبت کرده‌اند یا نه.'})
            return Response({'ok': True, 'message': 'کلیدها پذیرفته شد. قبل از فروش، یک خرید کوچک واقعی هم امتحان کنید.'})
        if section != 'payment':
            return Response(status=404)
        config = payment_config()
        if config['provider'] == 'demo':
            return Response({'ok': True, 'message': 'درگاه آزمایشی داخلی روشن است و به بانک وصل نمی‌شود.'})
        if not config['ready']:
            return Response({'ok': False, 'message': 'اول کد پذیرنده را ذخیره کنید.'})
        origin = next((item for item in settings.CORS_ALLOWED_ORIGINS), 'https://example.com')
        try:
            ok, _, reason = initiate_zarinpal_payment(10000, 'آزمایش اتصال فروشگاه', '', f'{origin}/payment/verify')
        except GatewayUnavailable:
            return Response({'ok': False, 'message': 'زرین‌پال جواب نداد. اینترنت سرور را بررسی کنید.'})
        return Response({'ok': ok, 'message': 'زرین‌پال کد پذیرنده را پذیرفت. پولی جابه‌جا نشد.' if ok else reason})
