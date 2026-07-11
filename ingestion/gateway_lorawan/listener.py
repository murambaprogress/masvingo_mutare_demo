"""ChirpStack-backed LoRaWAN listener that normalizes LADTP payloads
and decodes Modbus RTU responses from TUF2000B flow meters."""

import base64
import json
import logging
from typing import Any, Dict, List

from django.conf import settings
from django.utils import timezone

from mutare.models import FlowMeterReading, LoRaWANDevice, LoRaWANMessage
from ingestion.base_listener import BaseMQTTListener
from ingestion.services.lorawan_decoder import (
    LADTPDecoder,
    LADTPDecoderError,
    ModbusDecodeError,
    ModbusResponseDecoder,
)

logger = logging.getLogger('ingestion')


class LoRaWANListener(BaseMQTTListener):
    """Subscribe to ChirpStack uplinks and convert them into AI1–AI3 readings."""

    def __init__(self):
        super().__init__()
        decoder_cfg = getattr(settings, 'LADTP_DECODER_CONFIG', {})
        self.decoder = LADTPDecoder(
            ai_channel=decoder_cfg.get('AI_CHANNEL', 'AI1'),
            scale_factor=decoder_cfg.get('SCALE_FACTOR', 1.0),
            unit=decoder_cfg.get('UNIT', 'units'),
            default_address=decoder_cfg.get('DEFAULT_ADDRESS', 0),
        )
        self.modbus_decoder = ModbusResponseDecoder(
            start_address=decoder_cfg.get('MODBUS_START_ADDRESS', 1),
        )

    @property
    def gateway_id(self) -> str:
        return settings.LORAWAN_MQTT_CONFIG.get('GATEWAY_ID', 'LORAWAN_CHIRPSTACK')

    @property
    def topic(self) -> str:
        return settings.LORAWAN_MQTT_CONFIG.get('TOPIC', 'application/+/device/+/event/up')

    def get_mqtt_config(self) -> Dict[str, Any]:
        config = getattr(settings, 'LORAWAN_MQTT_CONFIG', {})
        if config.get('ENABLED'):
            return config
        return super().get_mqtt_config()

    def _on_connect(self, client, userdata, flags, reason_code, properties=None):
        """Skip GatewayStatus creation for the placeholder LORAWAN_CHIRPSTACK id."""
        if reason_code == 0:
            self.connected = True
            topic_pattern = f"{self.topic}/#"
            client.subscribe(topic_pattern)
            logger.info(f"[{self.gateway_id}] Connected and subscribed to {topic_pattern}")
            client.subscribe(self.topic)
            # Do NOT call _update_gateway_status — per-device IDs are used instead
        else:
            logger.error(f"[{self.gateway_id}] Connection failed with code: {reason_code}")

    def _on_disconnect(self, client, userdata, flags, reason_code, properties=None):
        """Skip GatewayStatus update for the placeholder LORAWAN_CHIRPSTACK id."""
        self.connected = False
        logger.warning(f"[{self.gateway_id}] Disconnected (code: {reason_code})")

    def _parse_payload(self, payload: str) -> Dict[str, Any]:
        data = json.loads(payload)
        return self._normalize_lorawan_payload(data)

    def _get_effective_gateway_id(self, topic: str, data: Dict[str, Any]) -> str:
        dev_eui = (
            data.get('devEui')
            or data.get('lorawan', {}).get('devEui')
            or data.get('deviceInfo', {}).get('devEui')
        )
        if dev_eui:
            return f"LORAWAN_{dev_eui.upper()}"
        return super()._get_effective_gateway_id(topic, data)

    def _normalize_lorawan_payload(self, data: Dict[str, Any]) -> Dict[str, Any]:
        sensor_datas: List[Dict[str, Any]] = []
        parse_error = ''
        parse_ok = False
        modbus_decoded = None

        base64_payload = data.get('data')
        if base64_payload:
            # 1) Try raw Modbus RTU decoding first (bypass mode)
            try:
                raw_bytes = base64.b64decode(base64_payload)
                if ModbusResponseDecoder.looks_like_modbus(raw_bytes):
                    modbus_decoded = self.modbus_decoder.decode(raw_bytes)
                    sensor_datas = modbus_decoded.sensor_datas
                    parse_ok = True
                    logger.info(
                        f"[{self.gateway_id}] Modbus decoded: flow={modbus_decoded.flow_rate:.3f} m³/h, "
                        f"vel={modbus_decoded.velocity:.3f} m/s, total+={modbus_decoded.total_positive:.1f}"
                    )
            except (ModbusDecodeError, Exception) as exc:
                logger.debug(f"[{self.gateway_id}] Not a Modbus response: {exc}")

            # 2) Fall back to LADTP if Modbus didn't match
            if not parse_ok and base64_payload:
                try:
                    decoded = self.decoder.decode(base64_payload)
                    sensor_datas = decoded.sensor_datas
                    parse_ok = True
                except LADTPDecoderError as exc:
                    parse_error = str(exc)
                    logger.warning(f"[{self.gateway_id}] LADTP decode error: {parse_error}")

        if not sensor_datas and isinstance(data.get('object'), dict):
            sensor_datas = self._sensor_datas_from_object(data['object'])
            parse_ok = bool(sensor_datas)

        dev_eui = data.get('deviceInfo', {}).get('devEui') or data.get('devEui')
        normalized = {
            'sensorDatas': sensor_datas,
            'times': data.get('time'),
            'timestamp': data.get('txInfo', {}).get('time'),
            'devEui': dev_eui,
            'modbus': modbus_decoded,  # attach for downstream processing
            'lorawan': {
                'devEui': dev_eui,
                'parseOk': parse_ok,
                'parseError': parse_error,
                'fPort': data.get('fPort'),
                'fCnt': data.get('fCnt'),
                'raw': {
                    'applicationId': data.get('applicationId'),
                    'deviceName': data.get('deviceName'),
                    'fCnt': data.get('fCnt'),
                },
            },
        }

        return normalized

    def _sensor_datas_from_object(self, obj: Dict[str, Any]) -> List[Dict[str, Any]]:
        sensor_datas: List[Dict[str, Any]] = []
        for key, value in obj.items():
            if value is None:
                continue
            if key.upper() in {'AI1', 'AI2', 'AI3'}:
                sensor_datas.append({'flag': key.upper(), 'value': value})
        if not sensor_datas:
            # As a fallback, push the first numeric field into the configured AI channel.
            for value in obj.values():
                if isinstance(value, (int, float)):
                    sensor_datas.append({'flag': self.decoder.ai_channel, 'value': value})
                    break
        return sensor_datas

    def _ingest_gateway_payload(self, gateway_id: str, topic: str, payload: str, data: Dict[str, Any], received_at):
        """Extend parent method to also update LoRaWANDevice.last_seen,
        store LoRaWANMessage metadata, and create FlowMeterReading when
        Modbus data is decoded."""
        # Call parent implementation (stores GatewayMessage + AI readings)
        super()._ingest_gateway_payload(gateway_id, topic, payload, data, received_at)

        # Extract fields from the raw ChirpStack JSON
        raw_json = {}
        try:
            raw_json = json.loads(payload) if isinstance(payload, str) else payload
        except Exception:
            pass

        dev_eui = data.get('devEui') or data.get('lorawan', {}).get('devEui')
        if not dev_eui:
            return

        dev_eui_lower = dev_eui.lower()
        now = timezone.now()

        # --- Store LoRaWANMessage with proper metadata ---
        try:
            rx_info = raw_json.get('rxInfo', [{}])
            first_rx = rx_info[0] if rx_info else {}
            LoRaWANMessage.objects.create(
                dev_eui=dev_eui_lower,
                f_port=raw_json.get('fPort'),
                f_cnt=raw_json.get('fCnt'),
                payload_hex=raw_json.get('data', ''),
                rssi=first_rx.get('rssi'),
                snr=first_rx.get('snr'),
            )
        except Exception as exc:
            logger.error(f"[{gateway_id}] Failed to store LoRaWANMessage: {exc}")

        # --- Update LoRaWANDevice.last_seen ---
        dev_addr = raw_json.get('devAddr', '')
        try:
            device, created = LoRaWANDevice.objects.update_or_create(
                dev_eui=dev_eui_lower,
                defaults={
                    'last_seen': now,
                    'name': raw_json.get('deviceInfo', {}).get('deviceName') or f'LoRa-{dev_eui_lower}',
                    **(({'dev_addr': dev_addr} if dev_addr else {})),
                }
            )
            if created:
                logger.info(f"[{gateway_id}] Created LoRaWANDevice {dev_eui_lower}")
            else:
                logger.debug(f"[{gateway_id}] Updated LoRaWANDevice {dev_eui_lower} last_seen={now}")
        except Exception as exc:
            logger.error(f"[{gateway_id}] Failed to update LoRaWANDevice: {exc}")
            device = None

        # --- Create FlowMeterReading if Modbus data was decoded ---
        modbus_result = data.get('modbus')
        if modbus_result and device:
            try:
                reading = FlowMeterReading.objects.create(
                    device=device,
                    flow_rate=modbus_result.flow_rate,
                    velocity=modbus_result.velocity,
                    total_positive=modbus_result.total_positive,
                    total_negative=modbus_result.total_negative,
                    raw_data=modbus_result.raw_data.hex(),
                )
                logger.info(
                    f"[{gateway_id}] FlowMeterReading #{reading.id}: "
                    f"flow={reading.flow_rate:.3f} m³/h, vel={reading.velocity:.3f} m/s"
                )

                # --- Check alarm thresholds and send notifications ---
                try:
                    from mutare.services.alarm_service import check_flow_meter_alarm
                    check_flow_meter_alarm(device, reading)
                except Exception as alarm_exc:
                    logger.error(f"[{gateway_id}] Alarm check failed: {alarm_exc}")

            except Exception as exc:
                logger.error(f"[{gateway_id}] Failed to store FlowMeterReading: {exc}")
