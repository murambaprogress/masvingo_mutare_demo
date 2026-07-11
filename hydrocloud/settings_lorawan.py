"""
Django settings for the LoRaWAN-only backend server.

Inherits everything from the main settings, then overrides:
  - ROOT_URLCONF → lorawan-only URLs (no radar routes)
  - ENABLE_LORAWAN_GATEWAY → always True
  - Radar MQTT listeners → disabled
  - Separate logging to logs/lorawan_*.log
"""

# Import everything from the main settings
from hydrocloud.settings import *  # noqa: F401, F403

# ──────────────────────────────────────────────
# Override: use LoRaWAN-only URL configuration
# ──────────────────────────────────────────────
ROOT_URLCONF = 'hydrocloud.urls_lorawan'

# ──────────────────────────────────────────────
# Override: always enable LoRaWAN gateway
# ──────────────────────────────────────────────
ENABLE_LORAWAN_GATEWAY = True

LORAWAN_MQTT_CONFIG['ENABLED'] = True  # noqa: F405

# ──────────────────────────────────────────────
# Override: disable radar/Masvingo MQTT gateways
# on this server (they run on the radar backend)
# ──────────────────────────────────────────────
MQTT_CONFIG['GATEWAY_A_TOPIC'] = ''  # noqa: F405
MQTT_CONFIG['GATEWAY_B_TOPIC'] = ''  # noqa: F405

# ──────────────────────────────────────────────
# Logging: separate log files for the LoRaWAN server
# ──────────────────────────────────────────────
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
        'mutare': {
            'handlers': ['console'],
            'level': 'DEBUG',
            'propagate': False,
        },
    },
}
