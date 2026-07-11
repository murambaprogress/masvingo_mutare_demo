"""
Base MQTT Listener class.
Provides common functionality for all gateway listeners.
"""

import json
import logging
import ssl
import time
from abc import ABC, abstractmethod
from datetime import datetime
from typing import Optional, Dict, Any

import paho.mqtt.client as mqtt
from django.conf import settings
from django.db import close_old_connections
from django.utils import timezone
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

from api.models import GatewayMessage, AnalogueReading, GatewayStatus, AiReading, Device, CalibratedReading
from api.services.alarms import evaluate_alarms_for_reading
from api.services.gateway_offline_alerts import mark_gateway_offline, mark_gateway_online


logger = logging.getLogger('ingestion')


class BaseMQTTListener(ABC):
    """
    Abstract base class for MQTT gateway listeners.
    Subclasses must implement gateway_id and topic properties.
    """
    
    def __init__(self):
        self.client: Optional[mqtt.Client] = None
        self.connected = False
        self.message_count = 0
        self.channel_layer = None
        
    @property
    @abstractmethod
    def gateway_id(self) -> str:
        """Return the gateway identifier."""
        pass
    
    @property
    @abstractmethod
    def topic(self) -> str:
        """Return the MQTT topic to subscribe to."""
        pass

    def get_mqtt_config(self) -> Dict[str, Any]:
        """Return the MQTT configuration dictionary for this listener."""
        return getattr(settings, 'MQTT_CONFIG', {})

    def _configure_tls(self, client: mqtt.Client, config: Dict[str, Any]):
        """Configure TLS settings when requested."""
        ca_cert = config.get('CA_CERT') or None
        certfile = config.get('CLIENT_CERT') or None
        keyfile = config.get('CLIENT_KEY') or None

        tls_version_name = config.get('TLS_VERSION', 'PROTOCOL_TLS_CLIENT')
        tls_version = getattr(ssl, tls_version_name, ssl.PROTOCOL_TLS_CLIENT)
        client.tls_set(ca_certs=ca_cert, certfile=certfile, keyfile=keyfile, tls_version=tls_version)

        if config.get('TLS_INSECURE'):
            client.tls_insecure_set(True)

    def _parse_payload(self, payload: str) -> Dict[str, Any]:
        """Parse the MQTT payload. Subclasses may override to normalize data."""
        return json.loads(payload)

    def _get_effective_gateway_id(self, topic: str, data: Dict[str, Any]) -> str:
        """Allow subclasses to inject per-device gateway identifiers."""
        return self.gateway_id
    
    def setup(self):
        """Initialize MQTT client and channel layer."""
        config = self.get_mqtt_config()
        client_id_prefix = config.get('CLIENT_ID_PREFIX', 'hydrocloud')

        self.client = mqtt.Client(
            client_id=f"{client_id_prefix}-{self.gateway_id}-{int(time.time())}",
            protocol=mqtt.MQTTv311,
            callback_api_version=mqtt.CallbackAPIVersion.VERSION2
        )
        
        # Set credentials if provided
        mqtt_user = config.get('USER') or config.get('USERNAME')
        mqtt_pass = config.get('PASSWORD')
        if mqtt_user is not None and mqtt_pass is not None:
            self.client.username_pw_set(mqtt_user, mqtt_pass)

        if config.get('TLS_ENABLED'):
            try:
                self._configure_tls(self.client, config)
            except Exception as exc:
                logger.error(f"[{self.gateway_id}] Failed to configure TLS: {exc}")
                raise
        
        # Set callbacks
        self.client.on_connect = self._on_connect
        self.client.on_disconnect = self._on_disconnect
        self.client.on_message = self._on_message
        
        # Initialize channel layer for realtime updates
        try:
            self.channel_layer = get_channel_layer()
        except Exception as e:
            logger.warning(f"[{self.gateway_id}] Could not get channel layer: {e}")
    
    def connect(self):
        """Connect to MQTT broker."""
        config = self.get_mqtt_config()
        broker = config.get('BROKER', '127.0.0.1')
        port = config.get('PORT', 1883)
        keepalive = int(config.get('KEEPALIVE', 60))
        
        logger.info(f"[{self.gateway_id}] Connecting to MQTT broker {broker}:{port}")
        
        try:
            self.client.connect(broker, port, keepalive=keepalive)
            return True
        except Exception as e:
            logger.error(f"[{self.gateway_id}] Connection failed: {e}")
            return False
    
    def _on_connect(self, client, userdata, flags, reason_code, properties=None):
        """Handle successful connection."""
        if reason_code == 0:
            self.connected = True
            topic_pattern = f"{self.topic}/#"
            client.subscribe(topic_pattern)
            logger.info(f"[{self.gateway_id}] Connected and subscribed to {topic_pattern}")
            
            # Also subscribe to exact topic (no wildcard)
            client.subscribe(self.topic)
            
            # Update gateway status
            self._update_gateway_status(self.gateway_id, is_online=True)
        else:
            logger.error(f"[{self.gateway_id}] Connection failed with code: {reason_code}")
    
    def _on_disconnect(self, client, userdata, flags, reason_code, properties=None):
        """Handle disconnection."""
        self.connected = False
        logger.warning(f"[{self.gateway_id}] Disconnected (code: {reason_code})")
        self._update_gateway_status(self.gateway_id, is_online=False)
    
    def _on_message(self, client, userdata, msg):
        """Handle incoming MQTT message."""
        try:
            topic = msg.topic
            payload = msg.payload.decode('utf-8')
            
            logger.debug(f"[{self.gateway_id}] Received message on {topic}")
            
            # Store and process the message
            self._process_message(topic, payload)
            
        except Exception as e:
            logger.error(f"[{self.gateway_id}] Error processing message: {e}")
    
    def _process_message(self, topic: str, payload: str):
        """Store raw message and parse analogue readings."""
        close_old_connections()
        now = timezone.now()

        try:
            data = self._parse_payload(payload)
        except Exception as exc:
            logger.warning(f"[{self.gateway_id}] Failed to parse payload: {exc}")
            data = {}

        gateway_id = self._get_effective_gateway_id(topic, data)
        if not gateway_id:
            logger.warning(f"[{self.gateway_id}] Could not resolve gateway id for topic {topic}")
            return

        self._ingest_gateway_payload(gateway_id, topic, payload, data, now)

    def _ingest_gateway_payload(self, gateway_id: str, topic: str, payload: str, data: Dict[str, Any], received_at):
        """Persist the normalized payload for the resolved gateway."""
        device_time = data.get('times', data.get('timestamp', ''))

        message = GatewayMessage.objects.create(
            gateway_id=gateway_id,
            topic=topic,
            payload_raw=payload,
            device_time=device_time,
            received_at=received_at,
        )

        device = Device.objects.filter(gateway_id=gateway_id, is_active=True).order_by('id').first()
        if device is None:
            device = Device.objects.create(
                gateway_id=gateway_id,
                name=f"Device {gateway_id}",
                description="Auto-created from gateway ingestion",
            )

        ai_payload, parse_ok, parse_error = self._extract_ai123(data)
        ai_reading = AiReading.objects.create(
            message=message,
            gateway_id=gateway_id,
            device=device,
            received_at=received_at,
            ai1=ai_payload.get('AI1'),
            ai2=ai_payload.get('AI2'),
            ai3=ai_payload.get('AI3'),
            parse_ok=parse_ok,
            parse_error=parse_error,
        )

        analogue_readings = self._store_ai_as_analogue_rows(gateway_id, ai_payload, message, received_at)
        calibrated_readings = self._store_calibrated_readings(gateway_id, ai_payload, device, received_at)

        alarms = evaluate_alarms_for_reading(device, ai_reading)

        self.message_count += 1
        self._update_gateway_status(gateway_id, is_online=True)
        self._broadcast_realtime(gateway_id, device, ai_reading, alarms)

        logger.info(
            f"[{gateway_id}] Stored message #{message.id} with {len(analogue_readings)} analogue readings"
        )
    
    def _extract_ai123(self, data: Dict[str, Any]) -> tuple[Dict[str, Optional[float]], bool, str]:
        """Extract only AI1–AI3 values from the payload.

        Supports flags: AI1/AI2/AI3 or legacy I1/I2/I3.
        """
        result: Dict[str, Optional[float]] = {'AI1': None, 'AI2': None, 'AI3': None}

        try:
            sensor_datas = data.get('sensorDatas', [])
            if not isinstance(sensor_datas, list):
                return result, False, 'sensorDatas is not a list'

            for item in sensor_datas:
                if not isinstance(item, dict):
                    continue
                flag = str(item.get('flag', '')).upper()
                value = item.get('value', None)
                if value is None:
                    continue

                try:
                    fval = float(value)
                except (TypeError, ValueError):
                    continue

                if flag in ('AI1', 'I1'):
                    result['AI1'] = fval
                elif flag in ('AI2', 'I2'):
                    result['AI2'] = fval
                elif flag in ('AI3', 'I3'):
                    result['AI3'] = fval

            # If none found, mark parse_ok False but still keep raw message
            if result['AI1'] is None and result['AI2'] is None and result['AI3'] is None:
                return result, False, 'AI1–AI3 missing'

            return result, True, ''
        except Exception as e:
            return result, False, str(e)[:255]

    def _store_ai_as_analogue_rows(
        self,
        gateway_id: str,
        ai_payload: Dict[str, Optional[float]],
        message: GatewayMessage,
        received_at,
    ) -> list:
        readings = []
        mapping = {
            'AI1': ('I1', 'ai1_tank_height'),
            'AI2': ('I2', 'ai2_tank_height'),
            'AI3': ('I3', 'ai3_tank_height'),
        }
        
        # Get device with tank settings
        device = Device.objects.filter(gateway_id=gateway_id, is_active=True).first()
        
        for ai_key, (channel, height_field) in mapping.items():
            val = ai_payload.get(ai_key)
            if val is None:
                continue
            
            # Get custom tank height for this sensor, fallback to 10m
            tank_height = 10.0
            if device:
                tank_height = getattr(device, height_field, 10.0)
            
            level_meters = AnalogueReading.convert_ma_to_level(float(val), tank_height)
            readings.append(
                AnalogueReading.objects.create(
                    message=message,
                    gateway_id=gateway_id,
                    channel=channel,
                    raw_value=float(val),
                    level_meters=level_meters,
                    received_at=received_at,
                )
            )
        return readings
    
    def _store_calibrated_readings(
        self,
        gateway_id: str,
        ai_payload: Dict[str, Optional[float]],
        device: Optional[Device],
        received_at,
    ) -> list:
        """Store calibrated readings with volume calculations."""
        readings = []
        
        if not device:
            return readings
        
        mapping = {
            'AI1': ('I1', 'ai1_tank_height', 'ai1_tank_radius'),
            'AI2': ('I2', 'ai2_tank_height', 'ai2_tank_radius'),
            'AI3': ('I3', 'ai3_tank_height', 'ai3_tank_radius'),
        }
        
        for ai_key, (channel, height_field, radius_field) in mapping.items():
            val = ai_payload.get(ai_key)
            if val is None:
                continue
            
            # Get tank parameters
            tank_height = getattr(device, height_field, 10.0)
            tank_radius = getattr(device, radius_field, 1.0)
            
            # Calculate calibrated level
            level_meters = AnalogueReading.convert_ma_to_level(float(val), tank_height)
            
            # Calculate volume
            volume_liters = CalibratedReading.calculate_volume(level_meters, tank_radius)
            
            # Use AI key as sensor name (AI1, AI2, AI3)
            sensor_name = ai_key
            
            # Create calibrated reading
            readings.append(
                CalibratedReading.objects.create(
                        gateway_id=gateway_id,
                    channel=channel,
                    sensor_name=sensor_name,
                    level_meters=level_meters,
                    volume_liters=volume_liters,
                    tank_height=tank_height,
                    tank_radius=tank_radius,
                    raw_value=float(val),
                    timestamp=received_at,
                    device=device,
                )
            )
        
        return readings
    
    def _update_gateway_status(self, gateway_id: str, is_online: bool):
        """Update gateway status in database."""
        try:
            now = timezone.now()
            status = GatewayStatus.objects.filter(gateway_id=gateway_id).first()

            # Online updates represent actual connectivity or message flow.
            if is_online:
                if status is None:
                    GatewayStatus.objects.create(
                        gateway_id=gateway_id,
                        last_seen=now,
                        message_count=self.message_count,
                        is_online=True,
                    )
                else:
                    status.last_seen = now
                    status.message_count = self.message_count
                    if not status.is_online:
                        # Clear offline alert state when we come back online.
                        mark_gateway_online(gateway_id)
                    else:
                        status.save(update_fields=['last_seen', 'message_count'])
                return

            # Offline updates (disconnect). Do NOT overwrite last_seen.
            if status is None:
                status = GatewayStatus.objects.create(
                    gateway_id=gateway_id,
                    last_seen=now,
                    message_count=self.message_count,
                    is_online=False,
                )
            else:
                status.message_count = self.message_count
                status.is_online = False
                status.save(update_fields=['message_count', 'is_online'])

            # Send "offline once until online" email
            mark_gateway_offline(gateway_id, offline_at=now)
        except Exception as e:
            logger.error(f"[{gateway_id}] Error updating status: {e}")
    
    def _broadcast_realtime(
        self,
        gateway_id: str,
        device: Optional[Device],
        ai_reading: AiReading,
        alarms: Dict[str, str],
    ):
        """Broadcast new AI1–AI3 readings via WebSocket."""
        if not self.channel_layer:
            return
        
        try:
            payload = {
                'event': 'reading',
                'device_id': device.id if device else None,
                'gateway_id': gateway_id,
                'timestamp': ai_reading.received_at.isoformat(),
                'AI1': ai_reading.ai1,
                'AI2': ai_reading.ai2,
                'AI3': ai_reading.ai3,
                'alarms': alarms,
            }
            
            # Send to combined stream
            async_to_sync(self.channel_layer.group_send)(
                'readings_all',
                {'type': 'reading_update', 'payload': payload}
            )
            
            # Send to gateway-specific stream
            async_to_sync(self.channel_layer.group_send)(
                f'readings_{gateway_id}',
                {'type': 'reading_update', 'payload': payload}
            )

            # Send to device-specific stream if known
            if device:
                async_to_sync(self.channel_layer.group_send)(
                    f'readings_device_{device.id}',
                    {'type': 'reading_update', 'payload': payload}
                )
            
        except Exception as e:
            logger.warning(f"[{gateway_id}] Error broadcasting realtime: {e}")
    
    def run_forever(self):
        """Run the listener loop."""
        self.setup()
        
        while True:
            if not self.connected:
                if self.connect():
                    self.client.loop_start()
                else:
                    logger.info(f"[{self.gateway_id}] Retrying in 5 seconds...")
                    time.sleep(5)
                    continue
            
            time.sleep(1)
    
    def stop(self):
        """Stop the listener."""
        if self.client:
            self.client.loop_stop()
            self.client.disconnect()
            logger.info(f"[{self.gateway_id}] Listener stopped")
