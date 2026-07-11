"""
WebSocket URL routing for realtime app.
"""

from django.urls import re_path
from . import consumers

websocket_urlpatterns = [
    # All readings combined
    re_path(r'ws/readings/$', consumers.ReadingsConsumer.as_asgi()),
    # Device-specific readings
    re_path(r'ws/readings/(?P<device_id>\d+)/$', consumers.ReadingsConsumer.as_asgi()),
    # Back-compat device-specific readings
    re_path(r'ws/readings/device/(?P<device_id>\d+)/$', consumers.ReadingsConsumer.as_asgi()),
    # Gateway-specific readings
    re_path(r'ws/readings/(?P<gateway_id>\w+)/$', consumers.ReadingsConsumer.as_asgi()),
    # Gateway status updates
    re_path(r'ws/status/$', consumers.GatewayStatusConsumer.as_asgi()),
]
