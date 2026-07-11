"""Utilities for decoding LoRaWAN uplink payloads.

Supports:
  - RisingHF LADTP frames
  - Raw Modbus RTU responses from TUF2000B flow meters (via RHF3M485 bypass mode)
"""

from __future__ import annotations

import base64
import logging
import struct
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

logger = logging.getLogger('ingestion')


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------

class LADTPDecoderError(Exception):
    """Raised when a LADTP frame cannot be parsed."""


class ModbusDecodeError(Exception):
    """Raised when a Modbus RTU response cannot be parsed."""


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class DecodedLADTP:
    """Normalized representation of a LADTP payload."""

    sensor_datas: List[Dict[str, Any]]
    measurements: Dict[str, Any]
    metadata: Dict[str, Any]


@dataclass
class DecodedModbusResponse:
    """Parsed Modbus RTU read-holding-registers response."""

    slave_address: int
    function_code: int
    registers: List[int]
    raw_data: bytes
    flow_rate: float = 0.0
    velocity: float = 0.0
    total_positive: float = 0.0
    total_negative: float = 0.0
    signal_quality: float = 0.0
    sensor_datas: List[Dict[str, Any]] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Modbus CRC-16
# ---------------------------------------------------------------------------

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


# ---------------------------------------------------------------------------
# Modbus RTU response decoder
# ---------------------------------------------------------------------------

class ModbusResponseDecoder:
    """Decode Modbus RTU responses from TUF2000B flow meters.

    Expected uplink payload when RHF3M485 is in bypass mode (BP=ON) and the
    TUF2000B responds to a read-holding-registers (FC 0x03) request::

        [slave_addr][0x03][byte_count][reg_data ...][CRC_lo][CRC_hi]

    For a 6-register read (registers 1-6) the response is 17 bytes:
        1 + 1 + 1 + 12 + 2 = 17
    """

    # TUF2000B register map (address → description)
    # Registers are 16-bit; IEEE-754 floats span 2 consecutive registers.
    REGISTER_MAP = {
        1: 'flow_rate',       # regs 1-2  → float (m³/h)
        3: 'velocity',        # regs 3-4  → float (m/s)
        9: 'total_positive',  # regs 9-10 → float (m³)
        11: 'total_negative', # regs 11-12 → float (m³)
        92: 'signal_quality', # regs 92-93 → float (%)
    }

    def __init__(self, start_address: int = 1):
        self.start_address = start_address

    def decode(self, raw_or_b64: str | bytes) -> DecodedModbusResponse:
        """Decode a Modbus RTU response.

        Parameters
        ----------
        raw_or_b64 : str | bytes
            Either base64 encoded string or raw bytes.

        Returns
        -------
        DecodedModbusResponse
        """
        if isinstance(raw_or_b64, str):
            raw = base64.b64decode(raw_or_b64)
        else:
            raw = raw_or_b64

        if len(raw) < 5:
            raise ModbusDecodeError(f'Response too short ({len(raw)} bytes)')

        slave_addr = raw[0]
        function_code = raw[1]

        # Error response (FC | 0x80)
        if function_code & 0x80:
            error_code = raw[2] if len(raw) > 2 else 0
            raise ModbusDecodeError(
                f'Modbus exception: FC=0x{function_code:02X} error_code={error_code}'
            )

        if function_code not in (0x03, 0x04):
            raise ModbusDecodeError(f'Unexpected function code 0x{function_code:02X}')

        byte_count = raw[2]
        data_end = 3 + byte_count
        if len(raw) < data_end:
            raise ModbusDecodeError(
                f'Incomplete data: expected {byte_count} bytes, got {len(raw) - 3}'
            )
        data = raw[3:data_end]

        # CRC check (optional — some gateways strip CRC)
        if len(raw) >= data_end + 2:
            crc_received = raw[data_end] | (raw[data_end + 1] << 8)
            crc_calc = _modbus_crc16(raw[:data_end])
            if crc_received != crc_calc:
                logger.warning(
                    'Modbus CRC mismatch: received=0x%04X calculated=0x%04X',
                    crc_received, crc_calc,
                )

        # Unpack 16-bit register values (big-endian per Modbus spec)
        registers: List[int] = []
        for i in range(0, len(data), 2):
            if i + 1 < len(data):
                registers.append(struct.unpack('>H', data[i:i + 2])[0])

        # Decode TUF2000B engineering values
        result = DecodedModbusResponse(
            slave_address=slave_addr,
            function_code=function_code,
            registers=registers,
            raw_data=data,
        )
        self._decode_tuf2000b(result, registers)
        return result

    def _decode_tuf2000b(self, result: DecodedModbusResponse, registers: List[int]) -> None:
        """Populate engineering values from TUF2000B register contents."""

        def _read_float32(reg_addr: int) -> Optional[float]:
            idx = reg_addr - self.start_address
            if 0 <= idx and idx + 1 < len(registers):
                packed = struct.pack('>HH', registers[idx], registers[idx + 1])
                val = struct.unpack('>f', packed)[0]
                # Sanity-check against NaN / Inf
                if val != val or abs(val) > 1e15:
                    return None
                return val
            return None

        flow = _read_float32(1)
        vel = _read_float32(3)
        pos = _read_float32(9)
        neg = _read_float32(11)
        sig = _read_float32(92)

        result.flow_rate = flow if flow is not None else 0.0
        result.velocity = vel if vel is not None else 0.0
        result.total_positive = pos if pos is not None else 0.0
        result.total_negative = neg if neg is not None else 0.0
        result.signal_quality = sig if sig is not None else 0.0

        # Build sensor_datas list for the existing AI pipeline
        result.sensor_datas = [
            {'flag': 'AI1', 'value': result.flow_rate},
        ]
        if vel is not None:
            result.sensor_datas.append({'flag': 'AI2', 'value': result.velocity})

    @staticmethod
    def looks_like_modbus(raw: bytes) -> bool:
        """Quick heuristic: does this payload look like a Modbus RTU response?

        Checks:
          - Length ≥ 5
          - Byte[1] is 0x03 or 0x04 (read holding/input registers)
          - Byte[2] (byte count) matches remaining data length (±2 for CRC)
        """
        if len(raw) < 5:
            return False
        fc = raw[1]
        if fc not in (0x03, 0x04):
            return False
        byte_count = raw[2]
        # With CRC: len == 3 + byte_count + 2;  without CRC: len == 3 + byte_count
        expected_with_crc = 3 + byte_count + 2
        expected_no_crc = 3 + byte_count
        return len(raw) in (expected_with_crc, expected_no_crc)


# ---------------------------------------------------------------------------
# LADTP decoder (original)
# ---------------------------------------------------------------------------

class LADTPDecoder:
    """Decode RisingHF LADTP payloads into the sensorDatas format the app expects."""

    def __init__(
        self,
        *,
        ai_channel: str = 'AI1',
        scale_factor: float = 1.0,
        unit: str = 'units',
        default_address: int = 0,
    ) -> None:
        self.ai_channel = ai_channel
        self.scale_factor = scale_factor
        self.unit = unit
        self.default_address = default_address

    def decode(self, base64_payload: str) -> DecodedLADTP:
        raw = base64.b64decode(base64_payload)
        if len(raw) < 3:
            raise LADTPDecoderError('LADTP payload too short')

        frame_type = raw[0]
        header = raw[1]
        command_id = header & 0x0F
        address_length = 2 if command_id == 1 else 1

        if len(raw) < 2 + address_length:
            raise LADTPDecoderError('LADTP payload missing address bytes')

        address_slice = raw[2 : 2 + address_length]
        address = int.from_bytes(address_slice, byteorder='big', signed=False)
        cursor = 2 + address_length
        payload_bytes = raw[cursor:]

        measurements: Dict[str, Any] = {}
        sensor_datas: List[Dict[str, Any]] = []

        if len(payload_bytes) >= 4:
            total_flow_raw = int.from_bytes(payload_bytes[:4], byteorder='little', signed=False)
            scaled_value = total_flow_raw * self.scale_factor
            measurements['total_flow'] = scaled_value
            sensor_datas.append({'flag': self.ai_channel, 'value': scaled_value})
        else:
            raise LADTPDecoderError('LADTP payload missing 32-bit total flow value')

        metadata = {
            'frame_type': frame_type,
            'header': header,
            'command_id': command_id,
            'address': address if address_slice else self.default_address,
            'unit': self.unit,
            'raw_length': len(raw),
        }

        return DecodedLADTP(sensor_datas=sensor_datas, measurements=measurements, metadata=metadata)
