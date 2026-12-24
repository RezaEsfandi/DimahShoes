"""
Django settings for ecommerce project.
"""

import os
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured
from decouple import config
from datetime import timedelta

# Build paths inside the project
BASE_DIR = Path(__file__).resolve().parent.parent
STORE_PROFILE = {'id': config('STORE_PROJECT_ID', default='dimah-shoes'), 'preset': 'shoes'}

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = config('DEBUG', default=False, cast=bool)

# Fail closed in production instead of silently using a known development key.
SECRET_KEY = config('SECRET_KEY', default='')
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = 'django-insecure-development-only'
    else:
        raise ImproperlyConfigured('SECRET_KEY must be set when DEBUG=False')

ALLOWED_HOSTS = [
    host.strip()
    for host in config('ALLOWED_HOSTS', default='localhost,127.0.0.1').split(',')
    if host.strip()
]

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    
    # Third party apps
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    'django_filters',
    
    # Local apps
    'accounts',
    'products',
    'orders',
    'payments',
    'reviews',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# Database
DB_ENGINE = config('DB_ENGINE', default='sqlite').lower()
if DB_ENGINE in {'postgres', 'postgresql'}:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': config('DB_NAME', default='ecommerce_db'),
            'USER': config('DB_USER', default='postgres'),
            'PASSWORD': config('DB_PASSWORD', default=''),
            'HOST': config('DB_HOST', default='localhost'),
            'PORT': config('DB_PORT', default='5432'),
            'CONN_MAX_AGE': config('DB_CONN_MAX_AGE', default=60, cast=int),
        }
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
            # Take the write lock up front and wait for it; otherwise two requests
            # that read and then write fail at once with "database is locked".
            'OPTIONS': {'transaction_mode': 'IMMEDIATE', 'timeout': 20, 'init_command': 'PRAGMA journal_mode=WAL;'},
        }
    }

# Custom User Model
AUTH_USER_MODEL = 'accounts.User'

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Internationalization
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Tehran'
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage',
    },
}

# Media files
MEDIA_URL = 'media/'
MEDIA_ROOT = BASE_DIR / 'media'

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# REST Framework settings
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticatedOrReadOnly',
    ),
    'DEFAULT_PAGINATION_CLASS': 'config.pagination.CatalogPagination',
    'PAGE_SIZE': 20,
    'DEFAULT_FILTER_BACKENDS': (
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ),
    'DEFAULT_THROTTLE_CLASSES': [
        'config.throttling.FailClosedAnonRateThrottle',
        'config.throttling.FailClosedUserRateThrottle'
    ],
    'DEFAULT_THROTTLE_RATES': {
        # Mobile carriers put many shoppers behind one address, so the anonymous
        # budget stays generous; sensitive endpoints have their own tight limits.
        'anon': config('API_ANON_RATE', default='6000/hour'),
        'user': config('API_USER_RATE', default='3000/hour'),
    }
}

# JWT Settings
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15),  # Short-lived for security
    'REFRESH_TOKEN_LIFETIME': timedelta(days=30),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_HEADER_NAME': 'HTTP_AUTHORIZATION',
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
    # Changing a password invalidates every token issued before it.
    'CHECK_REVOKE_TOKEN': True,
    'REVOKE_TOKEN_CLAIM': 'hash_password',
}

# CORS Settings
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in config(
        'CORS_ALLOWED_ORIGINS',
        default='http://localhost:3300,http://127.0.0.1:3300,http://localhost:3302,http://127.0.0.1:3302'
    ).split(',')
    if origin.strip()
]
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in config('CSRF_TRUSTED_ORIGINS', default='').split(',')
    if origin.strip()
]

CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_ALL_ORIGINS = False  # Set to True only for development if needed
CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]
CORS_ALLOW_METHODS = [
    'DELETE',
    'GET',
    'OPTIONS',
    'PATCH',
    'POST',
    'PUT',
]

# SMS Settings
# Use 'console' for development, 'kavenegar' or 'ghasedak' for production
SMS_PROVIDER = config('SMS_PROVIDER', default='console' if DEBUG else 'kavenegar')
KAVENEGAR_API_KEY = config('KAVENEGAR_API_KEY', default='')
KAVENEGAR_SENDER = config('KAVENEGAR_SENDER', default='')
KAVENEGAR_TEMPLATE = config('KAVENEGAR_TEMPLATE', default='')  # approved template that carries %token
GHASEDAK_API_KEY = config('GHASEDAK_API_KEY', default='')
GHASEDAK_TEMPLATE = config('GHASEDAK_TEMPLATE', default='')
GHASEDAK_LINE_NUMBER = config('GHASEDAK_LINE_NUMBER', default='')  # Your Ghasedak line number
SMS_API_URL = config('SMS_API_URL', default='')
SMS_API_KEY = config('SMS_API_KEY', default='')

# Site Owner Settings - For order notifications
SITE_OWNER_MOBILE = config('SITE_OWNER_MOBILE', default='')

# ZarinPal Settings
ZARINPAL_MERCHANT_ID = config('ZARINPAL_MERCHANT_ID', default='')
ZARINPAL_SANDBOX = config('ZARINPAL_SANDBOX', default=True, cast=bool)
PAYMENT_PROVIDER = config('PAYMENT_PROVIDER', default='zarinpal')

# AWS S3 Settings
AWS_ACCESS_KEY_ID = config('AWS_ACCESS_KEY_ID', default='')
AWS_SECRET_ACCESS_KEY = config('AWS_SECRET_ACCESS_KEY', default='')
AWS_STORAGE_BUCKET_NAME = config('AWS_STORAGE_BUCKET_NAME', default='')
AWS_S3_REGION_NAME = config('AWS_S3_REGION_NAME', default='us-east-1')
AWS_S3_ENDPOINT_URL = config('AWS_S3_ENDPOINT_URL', default='') or None
AWS_S3_CUSTOM_DOMAIN = config('AWS_S3_CUSTOM_DOMAIN', default='') or None
USE_S3 = config('USE_S3', default=False, cast=bool)

if USE_S3:
    INSTALLED_APPS.append('storages')
    STORAGES['default'] = {
        'BACKEND': 'storages.backends.s3.S3Storage',
        'OPTIONS': {
            'bucket_name': AWS_STORAGE_BUCKET_NAME,
            'region_name': AWS_S3_REGION_NAME,
            'endpoint_url': AWS_S3_ENDPOINT_URL,
            'custom_domain': AWS_S3_CUSTOM_DOMAIN,
            'default_acl': None,
            'querystring_auth': False,
        },
    }

# Celery Configuration
CELERY_BROKER_URL = config('CELERY_BROKER_URL', default='redis://localhost:6379/0')
CELERY_RESULT_BACKEND = config('CELERY_RESULT_BACKEND', default='redis://localhost:6379/0')
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = TIME_ZONE
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_BEAT_SCHEDULE = {
    'release-stale-order-reservations': {
        'task': 'orders.release_stale_reservations',
        'schedule': config('ORDER_RESERVATION_CLEANUP_SECONDS', default=300, cast=int),
    },
}

# Sentry Configuration (Optional)
SENTRY_DSN = config('SENTRY_DSN', default='')
if SENTRY_DSN:
    import sentry_sdk
    sentry_sdk.init(
        dsn=SENTRY_DSN,
        traces_sample_rate=config('SENTRY_TRACES_SAMPLE_RATE', default=0.1, cast=float),
        send_default_pii=False
    )

# Logging
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
        'file': {
            'class': 'logging.FileHandler',
            'filename': BASE_DIR / 'logs' / 'django.log',
            'formatter': 'verbose',
        },
    },
    'root': {
        'handlers': ['console', 'file'],
        'level': 'INFO',
    },
    'loggers': {
        'django': {
            'handlers': ['console', 'file'],
            'level': 'INFO',
            'propagate': False,
        },
    },
}

# Create logs directory
os.makedirs(BASE_DIR / 'logs', exist_ok=True)

# Unpaid orders release their reserved stock after this window.
ORDER_RESERVATION_MINUTES = config('ORDER_RESERVATION_MINUTES', default=30, cast=int)


# Production security switches. Keep them disabled in local development and
# explicitly enable them behind HTTPS in production.
SECURE_SSL_REDIRECT = config('SECURE_SSL_REDIRECT', default=False, cast=bool)
SESSION_COOKIE_SECURE = config('SESSION_COOKIE_SECURE', default=not DEBUG, cast=bool)
CSRF_COOKIE_SECURE = config('CSRF_COOKIE_SECURE', default=not DEBUG, cast=bool)
SECURE_HSTS_SECONDS = config('SECURE_HSTS_SECONDS', default=0, cast=int)
SECURE_HSTS_INCLUDE_SUBDOMAINS = config('SECURE_HSTS_INCLUDE_SUBDOMAINS', default=False, cast=bool)
SECURE_HSTS_PRELOAD = config('SECURE_HSTS_PRELOAD', default=False, cast=bool)
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_REFERRER_POLICY = 'same-origin'
SESSION_COOKIE_HTTPONLY = True
DATA_UPLOAD_MAX_MEMORY_SIZE = 2 * 1024 * 1024

if config('USE_X_FORWARDED_PROTO', default=False, cast=bool):
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Only enable behind the private deployment gateway, which overwrites this header.
USE_X_FORWARDED_HOST = config('USE_X_FORWARDED_HOST', default=False, cast=bool)

# Authentication counters/cooldowns are shared by every Gunicorn worker.
CACHE_URL = config('CACHE_URL', default='' if DEBUG else 'redis://127.0.0.1:6379/1')
if CACHE_URL:
    if not CACHE_URL.startswith(('redis://', 'rediss://')):
        raise ImproperlyConfigured('CACHE_URL requires a Redis URL')
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': CACHE_URL,
                         'OPTIONS': {'socket_connect_timeout': 2, 'socket_timeout': 2}}}
elif DEBUG:
    CACHES = {'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'ecommerce-development'}}
else:
    raise ImproperlyConfigured('Production authentication requires CACHE_URL for shared Redis counters')


def bounded_auth_setting(name, default, maximum):
    value = config(name, default=default, cast=int)
    if not 1 <= value <= maximum:
        raise ImproperlyConfigured(f'{name} is outside its supported bounds')
    return value


AUTH_TRUST_PROXY_IP = config('AUTH_TRUST_PROXY_IP', default=False, cast=bool)
AUTH_OTP_MAX_ATTEMPTS = bounded_auth_setting('AUTH_OTP_MAX_ATTEMPTS', 5, 5)
AUTH_OTP_RESEND_SECONDS = bounded_auth_setting('AUTH_OTP_RESEND_SECONDS', 60, 3600)
AUTH_SEND_IP_LIMIT = bounded_auth_setting('AUTH_SEND_IP_LIMIT', 10, 100)
AUTH_SEND_IP_WINDOW = bounded_auth_setting('AUTH_SEND_IP_WINDOW', 600, 86400)
AUTH_VERIFY_IP_LIMIT = bounded_auth_setting('AUTH_VERIFY_IP_LIMIT', 50, 500)
AUTH_VERIFY_IP_WINDOW = bounded_auth_setting('AUTH_VERIFY_IP_WINDOW', 600, 86400)
AUTH_ADMIN_FAILURE_LIMIT = bounded_auth_setting('AUTH_ADMIN_FAILURE_LIMIT', 10, 100)
AUTH_ADMIN_FAILURE_WINDOW = bounded_auth_setting('AUTH_ADMIN_FAILURE_WINDOW', 900, 86400)
AUTH_REFRESH_IP_LIMIT = bounded_auth_setting('AUTH_REFRESH_IP_LIMIT', 300, 5000)
ADMIN_SESSION_HOURS = bounded_auth_setting('ADMIN_SESSION_HOURS', 12, 168)
FORM_IP_LIMIT = bounded_auth_setting('FORM_IP_LIMIT', 10, 200)
FORM_IP_WINDOW = bounded_auth_setting('FORM_IP_WINDOW', 3600, 86400)
AUTH_ADMIN_IP_LIMIT = bounded_auth_setting('AUTH_ADMIN_IP_LIMIT', 30, 300)
AUTH_ADMIN_IP_WINDOW = bounded_auth_setting('AUTH_ADMIN_IP_WINDOW', 60, 86400)
