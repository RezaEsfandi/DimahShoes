from django.db import models
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager
from django.utils.translation import gettext_lazy as _
from django.core.validators import RegexValidator
import secrets
from datetime import timedelta
from django.utils import timezone
from django.conf import settings


class UserManager(BaseUserManager):
    def create_user(self, mobile, password=None, **extra_fields):
        if not mobile:
            raise ValueError('The Mobile field must be set')
        user = self.model(mobile=mobile, **extra_fields)
        if password:
            user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, mobile, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True.')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True.')

        return self.create_user(mobile, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    mobile_regex = RegexValidator(
        regex=r'^09\d{9}$',
        message="Mobile number must be in format: '09xxxxxxxxx'"
    )
    
    mobile = models.CharField(
        _('mobile number'),
        max_length=11,
        unique=True,
        validators=[mobile_regex]
    )
    full_name = models.CharField(_('full name'), max_length=255, blank=True)
    email = models.EmailField(_('email address'), blank=True, null=True)
    avatar = models.ImageField(_('avatar'), upload_to='avatars/', blank=True, null=True)
    
    is_active = models.BooleanField(_('active'), default=True)
    is_staff = models.BooleanField(_('staff status'), default=False)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    objects = UserManager()
    
    USERNAME_FIELD = 'mobile'
    REQUIRED_FIELDS = []
    
    class Meta:
        verbose_name = _('user')
        verbose_name_plural = _('users')
        db_table = 'users'
        indexes = [
            models.Index(fields=['mobile']),
            models.Index(fields=['created_at']),
        ]
    
    def __str__(self):
        return self.mobile
    
    @property
    def display_name(self):
        return self.full_name if self.full_name else self.mobile


class OTPVerification(models.Model):
    mobile = models.CharField(max_length=11)
    code = models.CharField(max_length=6)
    is_verified = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        verbose_name = _('OTP verification')
        verbose_name_plural = _('OTP verifications')
        db_table = 'otp_verifications'
        indexes = [
            models.Index(fields=['mobile', 'code']),
            models.Index(fields=['expires_at']),
        ]
    
    def __str__(self):
        return f"{self.mobile} - {self.code}"
    
    @staticmethod
    def generate_code():
        return f'{secrets.randbelow(1_000_000):06d}'
    
    def is_expired(self):
        return timezone.now() > self.expires_at

    def claim(self, code):
        """A conditional UPDATE claims the code once, including across workers."""
        pending = type(self).objects.filter(pk=self.pk, is_verified=False, expires_at__gt=timezone.now(),
                                            attempts__lt=settings.AUTH_OTP_MAX_ATTEMPTS)
        if pending.filter(code=code).update(is_verified=True):
            return True
        pending.exclude(code=code).update(attempts=models.F('attempts') + 1)
        return False
    
    @classmethod
    def create_otp(cls, mobile):
        # Invalidate old OTPs
        cls.objects.filter(mobile=mobile, is_verified=False).delete()
        
        # Create new OTP
        code = cls.generate_code()
        expires_at = timezone.now() + timedelta(minutes=2)
        
        return cls.objects.create(
            mobile=mobile,
            code=code,
            expires_at=expires_at
        )


class Address(models.Model):
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='addresses',
        verbose_name=_('user')
    )
    title = models.CharField(_('title'), max_length=100)
    full_name = models.CharField(_('full name'), max_length=255)
    mobile = models.CharField(_('mobile'), max_length=11)
    province = models.CharField(_('province'), max_length=100)
    city = models.CharField(_('city'), max_length=100)
    address = models.TextField(_('address'))
    postal_code = models.CharField(_('postal code'), max_length=10)
    is_default = models.BooleanField(_('default address'), default=False)
    
    created_at = models.DateTimeField(_('created at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated at'), auto_now=True)
    
    class Meta:
        verbose_name = _('address')
        verbose_name_plural = _('addresses')
        db_table = 'addresses'
        indexes = [
            models.Index(fields=['user', 'is_default']),
        ]
    
    def __str__(self):
        return f"{self.user.mobile} - {self.title}"
    
    def save(self, *args, **kwargs):
        if self.is_default:
            # Set all other addresses as non-default
            Address.objects.filter(user=self.user, is_default=True).update(is_default=False)
        super().save(*args, **kwargs)


class NewsletterSubscriber(models.Model):
    email = models.EmailField(unique=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'newsletter_subscribers'
        ordering = ['-created_at']

    def __str__(self):
        return self.email


class ContactMessage(models.Model):
    name = models.CharField(max_length=255)
    email = models.EmailField()
    mobile = models.CharField(max_length=20, blank=True)
    subject = models.CharField(max_length=255)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'contact_messages'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} - {self.subject}"


class SiteSetting(models.Model):
    key = models.CharField(max_length=100, unique=True)
    value = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'site_settings'
        ordering = ['key']

    def __str__(self):
        return self.key


class Integration(models.Model):
    """One outside connection (sms, payment). Read it through accounts.integrations."""
    name = models.CharField(max_length=20, unique=True)
    config = models.JSONField(default=dict)
    secrets = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'integrations'

    def __str__(self):
        return self.name
