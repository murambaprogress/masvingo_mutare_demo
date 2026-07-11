"""Service for sending LoRaWAN downlinks via ChirpStack gRPC API."""

from __future__ import annotations

import base64
import logging
import grpc
from typing import Optional

from django.conf import settings

logger = logging.getLogger('ingestion')


class LoRaWANDownlinkService:
    """Send downlinks to LoRaWAN devices via ChirpStack."""

    def __init__(self):
        self.server = getattr(settings, 'CHIRPSTACK_GRPC_SERVER', 'localhost:8082')
        self.admin_user = getattr(settings, 'CHIRPSTACK_ADMIN_USER', 'admin')
        self.admin_password = getattr(settings, 'CHIRPSTACK_ADMIN_PASSWORD', '')
        self._token: Optional[str] = None
        self._channel: Optional[grpc.Channel] = None

    def _get_channel(self) -> grpc.Channel:
        if self._channel is None:
            self._channel = grpc.insecure_channel(self.server)
        return self._channel

    def _get_token(self) -> str:
        if not self.admin_password:
            raise RuntimeError('CHIRPSTACK_ADMIN_PASSWORD is not configured')
        if self._token is None:
            from chirpstack_api import api
            channel = self._get_channel()
            auth_client = api.InternalServiceStub(channel)
            login_req = api.LoginRequest()
            login_req.email = self.admin_user
            login_req.password = self.admin_password
            login_resp = auth_client.Login(login_req)
            self._token = login_resp.jwt
        return self._token

    def send_downlink(
        self,
        dev_eui: str,
        data: bytes,
        *,
        f_port: int = 1,
        confirmed: bool = False,
    ) -> bool:
        """
        Queue a downlink for a device.
        
        Args:
            dev_eui: Device EUI (16 hex chars)
            data: Raw bytes to send
            f_port: LoRaWAN port (1-223)
            confirmed: Whether to request ACK
            
        Returns:
            True if queued successfully
        """
        try:
            from chirpstack_api import api
            
            channel = self._get_channel()
            token = self._get_token()
            metadata = [("authorization", f"Bearer {token}")]
            
            client = api.DeviceServiceStub(channel)
            
            req = api.EnqueueDeviceQueueItemRequest()
            req.queue_item.dev_eui = dev_eui.lower()
            req.queue_item.f_port = f_port
            req.queue_item.confirmed = confirmed
            req.queue_item.data = data
            
            resp = client.Enqueue(req, metadata=metadata)
            logger.info(f"Downlink queued for {dev_eui}: {data.hex()}, id={resp.id}")
            return True
            
        except grpc.RpcError as e:
            logger.error(f"Failed to queue downlink for {dev_eui}: {e.code()} - {e.details()}")
            return False
        except Exception as e:
            logger.error(f"Downlink error for {dev_eui}: {e}")
            return False

    def send_modbus_read(
        self,
        dev_eui: str,
        slave_address: int,
        register_start: int,
        register_count: int,
        *,
        function_code: int = 0x03,
        f_port: int = 1,
    ) -> bool:
        """
        Send a Modbus RTU read command via LoRaWAN downlink.
        
        Args:
            dev_eui: Device EUI
            slave_address: Modbus slave address (1-247)
            register_start: Starting register address
            register_count: Number of registers to read
            function_code: 0x03 (holding) or 0x04 (input) registers
            f_port: LoRaWAN port
            
        Returns:
            True if queued successfully
        """
        # Build Modbus RTU frame
        frame = bytearray([
            slave_address,
            function_code,
            (register_start >> 8) & 0xFF,
            register_start & 0xFF,
            (register_count >> 8) & 0xFF,
            register_count & 0xFF,
        ])
        
        # Calculate CRC-16 (Modbus)
        crc = self._modbus_crc16(frame)
        frame.append(crc & 0xFF)
        frame.append((crc >> 8) & 0xFF)
        
        logger.info(f"Sending Modbus read to {dev_eui}: addr={slave_address}, "
                   f"reg={register_start}, count={register_count}, frame={frame.hex()}")
        
        return self.send_downlink(dev_eui, bytes(frame), f_port=f_port)

    @staticmethod
    def _modbus_crc16(data: bytes) -> int:
        """Calculate Modbus CRC-16."""
        crc = 0xFFFF
        for byte in data:
            crc ^= byte
            for _ in range(8):
                if crc & 0x0001:
                    crc = (crc >> 1) ^ 0xA001
                else:
                    crc >>= 1
        return crc


# Singleton instance
_downlink_service: Optional[LoRaWANDownlinkService] = None


def get_downlink_service() -> LoRaWANDownlinkService:
    global _downlink_service
    if _downlink_service is None:
        _downlink_service = LoRaWANDownlinkService()
    return _downlink_service
