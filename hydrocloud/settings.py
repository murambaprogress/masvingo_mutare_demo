"""
Django settings for HydroCloud production backend.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent

# Security
SECRET_KEY = os.getenv('SECRET_KEY', 'django-insecure-change-me-in-production')
DEBUG = os.getenv('DEBUG', 'False').lower() in ('true', '1', 'yes')
ALLOWED_HOSTS = os.getenv('ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')

# Application definition
INSTALLED_APPS = [
    'daphne',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Third party
    'corsheaders',
    'rest_framework',
    'rest_framework.authtoken',
    'channels',
    # Local apps
    'api',
    'ingestion',
    'realtime',
    'mutare',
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

ROOT_URLCONF = 'hydrocloud.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [
            BASE_DIR / 'templates',
            BASE_DIR / 'staticfiles',
        ],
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

WSGI_APPLICATION = 'hydrocloud.wsgi.application'
ASGI_APPLICATION = 'hydrocloud.asgi.application'

# Database - MySQL
# Masvingo radar → 'default' (hydrocloud)
# Mutare LoRaWAN → 'mutare' (hydrocloud_mutare)
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.mysql',
        'NAME': os.getenv('MYSQL_DATABASE', 'hydrocloud'),
        'USER': os.getenv('MYSQL_USER', 'root'),
        'PASSWORD': os.getenv('MYSQL_PASSWORD', ''),
        'HOST': os.getenv('MYSQL_HOST', '127.0.0.1'),
        'PORT': os.getenv('MYSQL_PORT', '3306'),
        'OPTIONS': {
            'charset': 'utf8mb4',
            'init_command': "SET sql_mode='STRICT_TRANS_TABLES'",
            'connect_timeout': int(os.getenv('MYSQL_CONNECT_TIMEOUT', '10')),
            'read_timeout': int(os.getenv('MYSQL_READ_TIMEOUT', '30')),
            'write_timeout': int(os.getenv('MYSQL_WRITE_TIMEOUT', '30')),
        },
    },
    'mutare': {
        'ENGINE': 'django.db.backends.mysql',
        'NAME': os.getenv('MYSQL_DATABASE_MUTARE', 'hydrocloud_mutare'),
        'USER': os.getenv('MYSQL_USER', 'root'),
        'PASSWORD': os.getenv('MYSQL_PASSWORD', ''),
        'HOST': os.getenv('MYSQL_HOST', '127.0.0.1'),
        'PORT': os.getenv('MYSQL_PORT', '3306'),
        'OPTIONS': {
            'charset': 'utf8mb4',
            'init_command': "SET sql_mode='STRICT_TRANS_TABLES'",
            'connect_timeout': int(os.getenv('MYSQL_CONNECT_TIMEOUT', '10')),
            'read_timeout': int(os.getenv('MYSQL_READ_TIMEOUT', '30')),
            'write_timeout': int(os.getenv('MYSQL_WRITE_TIMEOUT', '30')),
        },
    },
}

# Database router: mutare models → mutare db, everything else → default db
DATABASE_ROUTERS = ['hydrocloud.db_router.MutareDBRouter']

# Redis Channel Layer for Django Channels
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            'hosts': [(
                os.getenv('REDIS_HOST', '127.0.0.1'),
                int(os.getenv('REDIS_PORT', 6379))
            )],
        },
    },
}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# Internationalization
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# Static files
STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'collected_static'
STATICFILES_DIRS = [
    BASE_DIR / 'staticfiles',
]

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# REST Framework configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'api.authentication.ViewerSessionAuthentication',
        'api.authentication.BillingAwareTokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 50,
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
    'DEFAULT_PARSER_CLASSES': [
        'rest_framework.parsers.JSONParser',
    ],
}

# CORS (for Vite/React frontend)
# Keep it permissive for development; tighten for production as needed.
CORS_ALLOW_ALL_ORIGINS = os.getenv('CORS_ALLOW_ALL_ORIGINS', 'True').lower() in ('true', '1', 'yes')

# Combine env-provided origins with the known production domains
_env_cors = [o.strip() for o in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if o.strip()]
CORS_ALLOWED_ORIGINS = _env_cors + [
    'https://chirongo.com',
    'https://www.chirongo.com',
    'https://masvingocctelemetry.org',
    'https://www.masvingocctelemetry.org',
]

# CSRF Trusted Origins (required for production behind reverse proxy)
_env_csrf = [o.strip() for o in os.getenv('CSRF_TRUSTED_ORIGINS', '').split(',') if o.strip()]
CSRF_TRUSTED_ORIGINS = _env_csrf + [
    'https://chirongo.com',
    'https://www.chirongo.com',
    'https://masvingocctelemetry.org',
    'https://www.masvingocctelemetry.org',
]

# Security settings for production
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', 'True').lower() in ('true', '1', 'yes')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_CONTENT_TYPE_NOSNIFF = True

# MQTT Configuration
MQTT_CONFIG = {
    'BROKER': os.getenv('MQTT_BROKER', '127.0.0.1'),
    'PORT': int(os.getenv('MQTT_PORT', 1883)),
    'USER': os.getenv('MQTT_USER', 'prog'),
    'PASSWORD': os.getenv('MQTT_PASSWORD', 'prog'),
    'GATEWAY_A_TOPIC': os.getenv('GATEWAY_A_TOPIC', '9YA123F0TFZ69A7T'),
    'GATEWAY_B_TOPIC': os.getenv('GATEWAY_B_TOPIC', 'AZ805X1845U5C7DL'),
}

ENABLE_LORAWAN_GATEWAY = os.getenv('ENABLE_LORAWAN_GATEWAY', 'False').lower() in ('true', '1', 'yes')

# Local Ollama service used by authenticated AI analytics endpoints.
OLLAMA_BASE_URL = os.getenv('OLLAMA_BASE_URL', 'http://127.0.0.1:11434')
OLLAMA_MODEL = os.getenv('OLLAMA_MODEL', 'qwen2:1.5b')
OLLAMA_CHAT_MODEL = os.getenv('OLLAMA_CHAT_MODEL', 'qwen2:1.5b')
OLLAMA_TIMEOUT_SECONDS = int(os.getenv('OLLAMA_TIMEOUT_SECONDS', '120'))

LORAWAN_MQTT_CONFIG = {
    'ENABLED': ENABLE_LORAWAN_GATEWAY,
    'BROKER': os.getenv('LORAWAN_MQTT_BROKER', os.getenv('CHIRPSTACK_MQTT_BROKER', '127.0.0.1')),
    'PORT': int(os.getenv('LORAWAN_MQTT_PORT', os.getenv('CHIRPSTACK_MQTT_PORT', 1885))),
    'USER': os.getenv('LORAWAN_MQTT_USER', os.getenv('CHIRPSTACK_MQTT_USERNAME', 'chirpstack')),
    'PASSWORD': os.getenv('LORAWAN_MQTT_PASSWORD', os.getenv('CHIRPSTACK_MQTT_PASSWORD', 'chirpstack')),
    'CLIENT_ID_PREFIX': os.getenv('LORAWAN_MQTT_CLIENT_ID_PREFIX', 'hydrocloud-lorawan'),
    'KEEPALIVE': int(os.getenv('LORAWAN_MQTT_KEEPALIVE', '60')),
    'TLS_ENABLED': os.getenv('LORAWAN_MQTT_TLS', 'False').lower() in ('true', '1', 'yes'),
    'TLS_INSECURE': os.getenv('LORAWAN_MQTT_TLS_INSECURE', 'False').lower() in ('true', '1', 'yes'),
    'CA_CERT': os.getenv('LORAWAN_MQTT_CA_CERT', ''),
    'CLIENT_CERT': os.getenv('LORAWAN_MQTT_CLIENT_CERT', ''),
    'CLIENT_KEY': os.getenv('LORAWAN_MQTT_CLIENT_KEY', ''),
    'TOPIC': os.getenv('LORAWAN_UPLINK_TOPIC', 'application/+/device/+/event/up'),
    'GATEWAY_ID': os.getenv('LORAWAN_GATEWAY_ID', 'LORAWAN_CHIRPSTACK'),
    'LABEL': os.getenv('LORAWAN_GATEWAY_LABEL', 'LoRaWAN (ChirpStack)'),
}

LADTP_DECODER_CONFIG = {
    'AI_CHANNEL': os.getenv('LADTP_AI_CHANNEL', 'AI1').upper(),
    'SCALE_FACTOR': float(os.getenv('LADTP_SCALE_FACTOR', '1.0')),
    'UNIT': os.getenv('LADTP_UNIT', 'units'),
    'DEFAULT_ADDRESS': int(os.getenv('LADTP_DEFAULT_ADDRESS', '0')),
}

# Timezone offset for display
TIMEZONE_OFFSET_HOURS = int(os.getenv('TIMEZONE_OFFSET_HOURS', 2))

# Logging configuration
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
    },
    'root': {
        'handlers': ['console'],
        'level': 'INFO',
    },
    'loggers': {
        'django': {
            'handlers': ['console'],
            'level': 'INFO',
            'propagate': False,
        },
        'ingestion': {
            'handlers': ['console'],
            'level': 'DEBUG',
            'propagate': False,
        },
    },
}

# Create logs directory
(BASE_DIR / 'logs').mkdir(exist_ok=True)

# Email Configuration (use environment variables; do not hardcode secrets)
EMAIL_BACKEND = os.getenv('EMAIL_BACKEND', 'django.core.mail.backends.smtp.EmailBackend')
EMAIL_HOST = os.getenv('EMAIL_HOST', 'smtp.gmail.com')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_USE_TLS = os.getenv('EMAIL_USE_TLS', 'True').lower() in ('true', '1', 'yes')
EMAIL_USE_SSL = os.getenv('EMAIL_USE_SSL', 'False').lower() in ('true', '1', 'yes')
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = os.getenv(
    'DEFAULT_FROM_EMAIL',
    f"Chirongo Cloud <{EMAIL_HOST_USER}>" if EMAIL_HOST_USER else 'Chirongo Cloud <noreply@localhost>'
)

# Site configuration
SITE_NAME = 'Chirongo Cloud'
FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:3000')

# Alarm email throttling
# How often to send reminder emails while a sensor remains in CRITICAL alarm state.
# Default: 3600 seconds (1 hour)
ALARM_REMINDER_INTERVAL_SECONDS = int(os.getenv('ALARM_REMINDER_INTERVAL_SECONDS', '3600'))

# Optional: WARNING email behavior (defaults used in code if unset)
ALARM_WARNING_MARGIN_METERS = float(os.getenv('ALARM_WARNING_MARGIN_METERS', '0.25'))
ALARM_WARNING_MARGIN_RATIO = float(os.getenv('ALARM_WARNING_MARGIN_RATIO', '0.05'))

# ==================== ADMIN USER MANAGEMENT ====================
# Self-registration: disabled (only admins can create users)
ALLOW_SELF_REGISTRATION = os.getenv('ALLOW_SELF_REGISTRATION', 'False').lower() in ('true', '1', 'yes')

# Admin email allowlist: only these emails can be granted admin (is_staff) privileges
ADMIN_EMAIL_ALLOWLIST = [
    e.strip().lower() for e in os.getenv('ADMIN_EMAIL_ALLOWLIST', 'prog@flowgridtech.com').split(',')
    if e.strip()
]

# MFA challenge expiry (seconds)
MFA_CHALLENGE_EXPIRY_SECONDS = int(os.getenv('MFA_CHALLENGE_EXPIRY_SECONDS', '300'))
