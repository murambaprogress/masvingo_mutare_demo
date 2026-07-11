"""
ASGI config for HydroCloud project.
Supports HTTP + WebSocket via Django Channels.
"""

import os
from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.auth import AuthMiddlewareStack

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'hydrocloud.settings')

# Initialize Django ASGI application early to ensure the app registry is populated
django_asgi_app = get_asgi_application()

# Import routing after Django setup
from realtime.routing import websocket_urlpatterns

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": AuthMiddlewareStack(
        URLRouter(websocket_urlpatterns)
    ),
})
