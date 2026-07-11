"""
Gateway B Listener: AZ805X1845U5C7DL
Listens to MQTT topic for this specific gateway.
"""

from ingestion.base_listener import BaseMQTTListener


class GatewayBListener(BaseMQTTListener):
    """Listener for Gateway B: AZ805X1845U5C7DL"""
    
    @property
    def gateway_id(self) -> str:
        return "AZ805X1845U5C7DL"
    
    @property
    def topic(self) -> str:
        return "AZ805X1845U5C7DL"
