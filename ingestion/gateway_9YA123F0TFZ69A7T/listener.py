"""
Gateway A Listener: 9YA123F0TFZ69A7T
Listens to MQTT topic for this specific gateway.
"""

from ingestion.base_listener import BaseMQTTListener


class GatewayAListener(BaseMQTTListener):
    """Listener for Gateway A: 9YA123F0TFZ69A7T"""
    
    @property
    def gateway_id(self) -> str:
        return "9YA123F0TFZ69A7T"
    
    @property
    def topic(self) -> str:
        return "9YA123F0TFZ69A7T"
