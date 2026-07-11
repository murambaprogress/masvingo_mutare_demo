# ChirpStack LoRaWAN Integration Plan for HydroCloud

**Document Version:** 1.0  
**Date:** February 6, 2026  
**Project:** HydroCloud Django Backend  

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Current Architecture Analysis](#current-architecture-analysis)
3. [Proposed Architecture](#proposed-architecture)
4. [Implementation Phases](#implementation-phases)
5. [Detailed Implementation Guide](#detailed-implementation-guide)
6. [Deployment Steps](#deployment-steps)
7. [Security Considerations](#security-considerations)
8. [Testing Strategy](#testing-strategy)
9. [Rollback Plan](#rollback-plan)
10. [Maintenance & Monitoring](#maintenance--monitoring)

---

## Executive Summary

This document outlines the integration plan for adding ChirpStack LoRaWAN support to the existing HydroCloud Django water tank monitoring system. The solution maintains the existing MySQL-based architecture while adding PostgreSQL support for ChirpStack, implements multi-tenancy with dedicated user accounts, and follows existing design patterns for gateway integration.

**Key Objectives:**
- ✅ Integrate ChirpStack LoRaWAN gateway alongside existing MQTT gateways
- ✅ Use PostgreSQL for ChirpStack while keeping MySQL as primary database
- ✅ Create dedicated user account for LoRaWAN gateway under same domain
- ✅ Zero breaking changes to existing functionality
- ✅ Maintain unified codebase and authentication system

---

## Current Architecture Analysis

### Existing Components

```
HydroCloud Django Backend
├── Database: MySQL
│   ├── User authentication & profiles
│   ├── Device management
│   ├── GatewayMessage (raw MQTT storage)
│   ├── AnalogueReading (parsed sensor data)
│   └── AlarmEvent, GatewayStatus, etc.
│
├── MQTT Ingestion Layer
│   ├── Gateway A: 9YA123F0TFZ69A7T
│   ├── Gateway B: AZ805X1845U5C7DL
│   └── Base MQTT Listener (base_listener.py)
│
├── REST API
│   ├── Django REST Framework
│   ├── Token-based authentication
│   └── Endpoints: /api/latest/, /api/history/, etc.
│
└── Real-time WebSocket
    ├── Django Channels
    └── Redis Channel Layer
```

### Current Gateway Pattern

Each gateway has its own module under `ingestion/`:
```
ingestion/
├── base_listener.py          # Abstract base class
├── gateway_9YA123F0TFZ69A7T/
│   └── listener.py            # Gateway A implementation
└── gateway_AZ805X1845U5C7DL/
    └── listener.py            # Gateway B implementation
```

**Key Insight:** The existing pattern is modular and easily extensible for LoRaWAN integration.

---

## Proposed Architecture

### High-Level Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────┐
│                  HydroCloud Django Project                       │
│                     (Same Domain, Same Codebase)                 │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────┐          ┌──────────────────────┐     │
│  │   MySQL Database    │          │ PostgreSQL Database  │     │
│  │   (Primary/Default) │          │  (ChirpStack Only)   │     │
│  ├─────────────────────┤          ├──────────────────────┤     │
│  │ • Users & Auth      │          │ • ChirpStack state   │     │
│  │ • UserProfile       │          │ • Device EUI keys    │     │
│  │ • Device            │          │ • Network metadata   │     │
│  │ • GatewayMessage    │          │ • LoRaWAN frames     │     │
│  │ • AnalogueReading   │          │ (Managed by          │     │
│  │ • AlarmEvent        │          │  ChirpStack)         │     │
│  │ • GatewayStatus     │          │                      │     │
│  └─────────────────────┘          └──────────────────────┘     │
│           ↓                                    ↓                │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │         Django Multi-Database Configuration             │   │
│  │   • 'default' → MySQL (R/W)                            │   │
│  │   • 'chirpstack' → PostgreSQL (Read-Only from Django)  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              MQTT Ingestion Layer                       │   │
│  │   ┌──────────────┐  ┌──────────────┐  ┌─────────────┐ │   │
│  │   │  Gateway A   │  │  Gateway B   │  │ LoRaWAN GW  │ │   │
│  │   │  Listener    │  │  Listener    │  │  Listener   │ │   │
│  │   └──────────────┘  └──────────────┘  └─────────────┘ │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Multi-Tenant User Management               │   │
│  │   • Admin users (staff)                                 │   │
│  │   • Gateway A user (normal user)                        │   │
│  │   • Gateway B user (normal user)                        │   │
│  │   • LoRaWAN Gateway user (normal user) ← NEW           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
                              ↓
                    ┌──────────────────┐
                    │   MQTT Broker    │
                    │   (mosquitto)    │
                    └──────────────────┘
                              ↓
        ┌───────────────────────────────────────┐
        ↓                     ↓                  ↓
┌───────────────┐    ┌──────────────┐    ┌─────────────────┐
│  Existing     │    │  Existing    │    │  ChirpStack     │
│  MQTT         │    │  MQTT        │    │  Application    │
│  Gateway A    │    │  Gateway B   │    │  Server         │
└───────────────┘    └──────────────┘    └─────────────────┘
                                                  ↓
                                          ┌──────────────────┐
                                          │  ChirpStack      │
                                          │  Network Server  │
                                          └──────────────────┘
                                                  ↓
                                          ┌──────────────────┐
                                          │  LoRaWAN         │
                                          │  Gateway Bridge  │
                                          └──────────────────┘
                                                  ↓
                                          ┌──────────────────┐
                                          │  Physical        │
                                          │  LoRaWAN Gateway │
                                          └──────────────────┘
                                                  ↓
                                          ┌──────────────────┐
                                          │  LoRa Sensor     │
                                          │  Devices (End    │
                                          │  Nodes)          │
                                          └──────────────────┘
```

### Data Flow

```
LoRa Sensor → LoRaWAN Gateway → ChirpStack Network Server 
    → ChirpStack Application Server → MQTT Broker 
    → Django LoRaWAN Listener → Parse & Store in MySQL 
    → Django Channels → WebSocket → Frontend Dashboard
```

---

## Implementation Phases

### Phase 1: Database Configuration (Day 1)
- Install PostgreSQL
- Configure Django multi-database support
- Create database router (optional)
- Test database connectivity

### Phase 2: ChirpStack Setup (Day 1-2)
- Install ChirpStack via Docker
- Configure ChirpStack to use PostgreSQL
- Set up MQTT integration
- Configure application and network server

### Phase 3: Django Integration Module (Day 2-3)
- Create `ingestion/gateway_lorawan/` module
- Implement LoRaWAN listener class
- Create payload decoder
- Implement data normalization

### Phase 4: User & Authentication Setup (Day 3)
- Create dedicated LoRaWAN user account
- Generate API tokens
- Configure device mappings
- Set up alarm thresholds

### Phase 5: Testing & Validation (Day 4-5)
- Unit tests for payload decoder
- Integration tests for MQTT listener
- End-to-end testing with real devices
- Performance testing

### Phase 6: Deployment (Day 5-6)
- Update production configuration
- Deploy to staging environment
- Production deployment
- Monitoring setup

---

## Detailed Implementation Guide

### 1. Multi-Database Configuration

#### File: `hydrocloud/settings.py`

**Add PostgreSQL database configuration:**

```python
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
        },
    },
    # ChirpStack PostgreSQL database (read-only from Django)
    'chirpstack': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.getenv('CHIRPSTACK_DB_NAME', 'chirpstack'),
        'USER': os.getenv('CHIRPSTACK_DB_USER', 'chirpstack'),
        'PASSWORD': os.getenv('CHIRPSTACK_DB_PASSWORD', 'chirpstack'),
        'HOST': os.getenv('CHIRPSTACK_DB_HOST', '127.0.0.1'),
        'PORT': os.getenv('CHIRPSTACK_DB_PORT', '5432'),
        'OPTIONS': {
            'connect_timeout': 10,
        },
    }
}

# Optional: Database router for ChirpStack queries
DATABASE_ROUTERS = ['hydrocloud.db_router.ChirpStackRouter']
```

#### File: `hydrocloud/db_router.py` (NEW)

```python
"""
Database router for multi-database setup.
Routes ChirpStack models to PostgreSQL, everything else to MySQL.
"""

class ChirpStackRouter:
    """
    A router to control database operations for ChirpStack models.
    """
    
    chirpstack_apps = {'chirpstack_app'}  # Add if you create ChirpStack models
    
    def db_for_read(self, model, **hints):
        """
        Attempts to read ChirpStack models go to chirpstack database.
        """
        if model._meta.app_label in self.chirpstack_apps:
            return 'chirpstack'
        return 'default'
    
    def db_for_write(self, model, **hints):
        """
        Attempts to write ChirpStack models go to chirpstack database.
        NOTE: Should be read-only from Django in production.
        """
        if model._meta.app_label in self.chirpstack_apps:
            return 'chirpstack'
        return 'default'
    
    def allow_relation(self, obj1, obj2, **hints):
        """
        Allow relations only within the same database.
        """
        db_set = {'default', 'chirpstack'}
        if obj1._state.db in db_set and obj2._state.db in db_set:
            return True
        return None
    
    def allow_migrate(self, db, app_label, model_name=None, **hints):
        """
        Ensure ChirpStack models only exist in chirpstack database.
        """
        if app_label in self.chirpstack_apps:
            return db == 'chirpstack'
        return db == 'default'
```

#### Update `.env` file:

```bash
# Existing MySQL configuration
MYSQL_DATABASE=hydrocloud
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306

# NEW: ChirpStack PostgreSQL configuration
CHIRPSTACK_DB_NAME=chirpstack
CHIRPSTACK_DB_USER=chirpstack
CHIRPSTACK_DB_PASSWORD=chirpstack_secure_password
CHIRPSTACK_DB_HOST=127.0.0.1
CHIRPSTACK_DB_PORT=5432

# NEW: ChirpStack MQTT Configuration
LORAWAN_ENABLED=True
CHIRPSTACK_MQTT_BROKER=127.0.0.1
CHIRPSTACK_MQTT_PORT=1883
CHIRPSTACK_MQTT_USER=chirpstack_mqtt
CHIRPSTACK_MQTT_PASSWORD=chirpstack_mqtt_password
```

#### Update `requirements.txt`:

```txt
# Add PostgreSQL adapter
psycopg2-binary>=2.9.9
```

---

### 2. MQTT Configuration Update

#### File: `hydrocloud/settings.py`

**Extend MQTT_CONFIG:**

```python
MQTT_CONFIG = {
    # Existing configuration
    'BROKER': os.getenv('MQTT_BROKER', '127.0.0.1'),
    'PORT': int(os.getenv('MQTT_PORT', 1883)),
    'USER': os.getenv('MQTT_USER', 'prog'),
    'PASSWORD': os.getenv('MQTT_PASSWORD', 'prog'),
    'GATEWAY_A_TOPIC': os.getenv('GATEWAY_A_TOPIC', '9YA123F0TFZ69A7T'),
    'GATEWAY_B_TOPIC': os.getenv('GATEWAY_B_TOPIC', 'AZ805X1845U5C7DL'),
    
    # NEW: LoRaWAN/ChirpStack configuration
    'LORAWAN_ENABLED': os.getenv('LORAWAN_ENABLED', 'False').lower() in ('true', '1', 'yes'),
    'LORAWAN_GATEWAY_ID': os.getenv('LORAWAN_GATEWAY_ID', 'LORAWAN_GATEWAY'),
    'CHIRPSTACK_MQTT_BROKER': os.getenv('CHIRPSTACK_MQTT_BROKER', '127.0.0.1'),
    'CHIRPSTACK_MQTT_PORT': int(os.getenv('CHIRPSTACK_MQTT_PORT', 1883)),
    'CHIRPSTACK_MQTT_USER': os.getenv('CHIRPSTACK_MQTT_USER', ''),
    'CHIRPSTACK_MQTT_PASSWORD': os.getenv('CHIRPSTACK_MQTT_PASSWORD', ''),
    'CHIRPSTACK_APPLICATION_ID': os.getenv('CHIRPSTACK_APPLICATION_ID', ''),
}
```

---

### 3. LoRaWAN Gateway Listener Module

Create the following directory structure:

```
ingestion/
└── gateway_lorawan/
    ├── __init__.py
    ├── listener.py         # Main MQTT listener
    ├── decoder.py          # Payload decoder
    ├── models.py           # Optional ChirpStack DB models
    └── README.md           # Documentation
```

#### File: `ingestion/gateway_lorawan/__init__.py`

```python
"""
LoRaWAN gateway integration module.
Handles ChirpStack MQTT integration and LoRaWAN payload decoding.
"""

from .listener import LoRaWANListener

__all__ = ['LoRaWANListener']
```

#### File: `ingestion/gateway_lorawan/listener.py`

```python
"""
ChirpStack LoRaWAN MQTT Listener.
Subscribes to ChirpStack application uplink events and processes LoRaWAN sensor data.
"""

import json
import logging
import base64
from typing import Optional, Dict, Any, List
from datetime import datetime

from django.conf import settings
from ingestion.base_listener import BaseMQTTListener
from .decoder import LoRaWANPayloadDecoder


logger = logging.getLogger('ingestion')


class LoRaWANListener(BaseMQTTListener):
    """
    ChirpStack MQTT listener for LoRaWAN sensor data.
    
    ChirpStack publishes uplink messages to:
        application/{application_id}/device/{dev_eui}/event/up
    
    Message format:
        {
          "deduplicationId": "...",
          "time": "2026-02-06T10:30:00Z",
          "deviceInfo": {
            "tenantId": "...",
            "tenantName": "...",
            "applicationId": "...",
            "applicationName": "...",
            "deviceProfileId": "...",
            "deviceProfileName": "...",
            "deviceName": "Sensor-001",
            "devEui": "0123456789abcdef"
          },
          "devAddr": "01234567",
          "adr": true,
          "dr": 5,
          "fCnt": 42,
          "fPort": 1,
          "confirmed": false,
          "data": "AQIDBAUGBwg=",  // Base64 encoded payload
          "rxInfo": [...],
          "txInfo": {...}
        }
    """
    
    def __init__(self):
        super().__init__()
        self.decoder = LoRaWANPayloadDecoder()
        self.application_id = settings.MQTT_CONFIG.get('CHIRPSTACK_APPLICATION_ID', '')
        
    @property
    def gateway_id(self) -> str:
        """Return the gateway identifier for LoRaWAN."""
        return settings.MQTT_CONFIG.get('LORAWAN_GATEWAY_ID', 'LORAWAN_GATEWAY')
    
    @property
    def topic(self) -> str:
        """
        ChirpStack uplink topic pattern.
        Subscribe to all devices in the application.
        """
        if self.application_id:
            return f"application/{self.application_id}/device/+/event/up"
        return "application/+/device/+/event/up"
    
    def get_mqtt_config(self) -> dict:
        """Override MQTT broker configuration for ChirpStack."""
        return {
            'broker': settings.MQTT_CONFIG.get('CHIRPSTACK_MQTT_BROKER', '127.0.0.1'),
            'port': settings.MQTT_CONFIG.get('CHIRPSTACK_MQTT_PORT', 1883),
            'username': settings.MQTT_CONFIG.get('CHIRPSTACK_MQTT_USER', ''),
            'password': settings.MQTT_CONFIG.get('CHIRPSTACK_MQTT_PASSWORD', ''),
        }
    
    def connect_mqtt(self):
        """Override to use ChirpStack MQTT configuration."""
        config = self.get_mqtt_config()
        
        import paho.mqtt.client as mqtt
        self.client = mqtt.Client(client_id=f"hydrocloud_lorawan_{id(self)}")
        
        if config['username']:
            self.client.username_pw_set(config['username'], config['password'])
        
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message
        
        logger.info(f"Connecting to ChirpStack MQTT broker at {config['broker']}:{config['port']}")
        self.client.connect(config['broker'], config['port'], keepalive=60)
    
    def parse_message(self, payload_dict: dict) -> List[Dict[str, Any]]:
        """
        Parse ChirpStack uplink message and extract sensor readings.
        
        Args:
            payload_dict: Parsed JSON from ChirpStack MQTT message
            
        Returns:
            List of reading dictionaries with gateway_id, channel, value, device_time
        """
        readings = []
        
        try:
            # Extract device information
            device_info = payload_dict.get('deviceInfo', {})
            dev_eui = device_info.get('devEui', 'unknown')
            device_name = device_info.get('deviceName', dev_eui)
            
            # Extract metadata
            f_port = payload_dict.get('fPort', 0)
            f_cnt = payload_dict.get('fCnt', 0)
            timestamp = payload_dict.get('time', '')
            
            # Decode base64 payload
            data_b64 = payload_dict.get('data', '')
            if not data_b64:
                logger.warning(f"Empty payload from device {dev_eui}")
                return readings
            
            payload_bytes = base64.b64decode(data_b64)
            logger.debug(f"Decoded payload from {dev_eui}: {payload_bytes.hex()} ({len(payload_bytes)} bytes)")
            
            # Use decoder to parse payload based on fPort
            decoded_values = self.decoder.decode(payload_bytes, f_port)
            
            if not decoded_values:
                logger.warning(f"No decoded values from device {dev_eui} on port {f_port}")
                return readings
            
            # Create unique gateway_id per device
            gateway_id = f"{self.gateway_id}_{dev_eui}"
            
            # Convert decoded values to readings
            for channel, value in decoded_values.items():
                readings.append({
                    'gateway_id': gateway_id,
                    'channel': channel,
                    'value': value,
                    'device_time': timestamp,
                    'metadata': {
                        'dev_eui': dev_eui,
                        'device_name': device_name,
                        'f_port': f_port,
                        'f_cnt': f_cnt,
                    }
                })
            
            logger.info(f"Parsed {len(readings)} readings from LoRaWAN device {device_name} ({dev_eui})")
            
        except base64.binascii.Error as e:
            logger.error(f"Base64 decode error: {e}")
        except Exception as e:
            logger.error(f"Failed to parse LoRaWAN message: {e}", exc_info=True)
        
        return readings
```

#### File: `ingestion/gateway_lorawan/decoder.py`

```python
"""
LoRaWAN Payload Decoder.
Decodes binary LoRaWAN payloads into sensor readings.
"""

import struct
import logging
from typing import Dict, Optional


logger = logging.getLogger('ingestion')


class LoRaWANPayloadDecoder:
    """
    Decode LoRaWAN sensor payloads.
    
    Supports multiple payload formats based on fPort.
    Customize this class based on your specific sensor payload formats.
    """
    
    def decode(self, payload: bytes, f_port: int) -> Dict[str, float]:
        """
        Decode payload based on fPort.
        
        Args:
            payload: Raw payload bytes
            f_port: LoRaWAN fPort (1-223)
            
        Returns:
            Dictionary mapping channel names to values
            Example: {'AI1': 4.5, 'AI2': 8.2, 'AI3': 3.1}
        """
        if f_port == 1:
            return self._decode_format_1(payload)
        elif f_port == 2:
            return self._decode_format_2(payload)
        elif f_port == 10:
            return self._decode_cayenne_lpp(payload)
        else:
            logger.warning(f"Unknown fPort {f_port}, attempting default decode")
            return self._decode_format_1(payload)
    
    def _decode_format_1(self, payload: bytes) -> Dict[str, float]:
        """
        Format 1: Three 4-byte floats (big-endian) for AI1, AI2, AI3.
        Total: 12 bytes
        
        Example payload: [3F 80 00 00] [40 00 00 00] [40 40 00 00]
                         = 1.0, 2.0, 3.0
        """
        if len(payload) < 12:
            logger.error(f"Format 1 requires 12 bytes, got {len(payload)}")
            return {}
        
        try:
            # Unpack 3 big-endian floats
            ai1, ai2, ai3 = struct.unpack('>fff', payload[:12])
            
            return {
                'AI1': ai1,
                'AI2': ai2,
                'AI3': ai3,
            }
        except struct.error as e:
            logger.error(f"Failed to unpack format 1: {e}")
            return {}
    
    def _decode_format_2(self, payload: bytes) -> Dict[str, float]:
        """
        Format 2: Three 2-byte integers (big-endian), scaled by 100.
        Total: 6 bytes
        
        Example payload: [01 F4] [03 E8] [05 DC]
                         = 500, 1000, 1500 → 5.0, 10.0, 15.0
        """
        if len(payload) < 6:
            logger.error(f"Format 2 requires 6 bytes, got {len(payload)}")
            return {}
        
        try:
            # Unpack 3 big-endian unsigned shorts
            ai1_raw, ai2_raw, ai3_raw = struct.unpack('>HHH', payload[:6])
            
            # Scale by 100 (e.g., 500 = 5.00 meters)
            return {
                'AI1': ai1_raw / 100.0,
                'AI2': ai2_raw / 100.0,
                'AI3': ai3_raw / 100.0,
            }
        except struct.error as e:
            logger.error(f"Failed to unpack format 2: {e}")
            return {}
    
    def _decode_cayenne_lpp(self, payload: bytes) -> Dict[str, float]:
        """
        Cayenne Low Power Payload (LPP) format.
        Standard format used by many LoRaWAN sensors.
        
        Format: [Channel] [Type] [Data...]
        
        Types:
        - 0x02: Analog Input (2 bytes, signed, 0.01 resolution)
        - 0x67: Temperature (2 bytes, signed, 0.1 °C)
        - 0x68: Humidity (1 byte, 0.5 %)
        
        Example: [01 02 00 C8] = Channel 1, Analog Input, 200 = 2.00
        """
        readings = {}
        offset = 0
        
        while offset < len(payload):
            if offset + 2 > len(payload):
                break
            
            channel = payload[offset]
            data_type = payload[offset + 1]
            offset += 2
            
            if data_type == 0x02:  # Analog Input
                if offset + 2 > len(payload):
                    break
                value_raw = struct.unpack('>h', payload[offset:offset+2])[0]
                value = value_raw / 100.0
                readings[f'AI{channel}'] = value
                offset += 2
            
            elif data_type == 0x67:  # Temperature
                if offset + 2 > len(payload):
                    break
                value_raw = struct.unpack('>h', payload[offset:offset+2])[0]
                value = value_raw / 10.0
                readings[f'TEMP{channel}'] = value
                offset += 2
            
            elif data_type == 0x68:  # Humidity
                if offset + 1 > len(payload):
                    break
                value_raw = payload[offset]
                value = value_raw / 2.0
                readings[f'HUM{channel}'] = value
                offset += 1
            
            else:
                logger.warning(f"Unknown Cayenne LPP type: 0x{data_type:02X}")
                break
        
        return readings
    
    def _convert_4_20ma_to_level(self, current_ma: float, tank_height: float = 10.0) -> float:
        """
        Convert 4-20mA current to water level.
        
        Args:
            current_ma: Current in milliamps
            tank_height: Tank height in meters
            
        Returns:
            Water level in meters
        """
        if current_ma < 4.0:
            return 0.0
        if current_ma > 20.0:
            return tank_height
        
        # Linear mapping: 4mA = 0m, 20mA = tank_height
        level = (current_ma - 4.0) / 16.0 * tank_height
        return round(level, 2)
```

#### File: `ingestion/gateway_lorawan/README.md`

```markdown
# LoRaWAN Gateway Integration

This module handles ChirpStack LoRaWAN sensor integration for HydroCloud.

## Overview

- **Listener**: `listener.py` - Subscribes to ChirpStack MQTT uplink events
- **Decoder**: `decoder.py` - Decodes binary LoRaWAN payloads
- **Models**: `models.py` - Optional ChirpStack database models (read-only)

## ChirpStack MQTT Topics

ChirpStack publishes device uplinks to:
```
application/{application_id}/device/{dev_eui}/event/up
```

## Payload Formats

### Format 1 (fPort 1): Three Floats
- 12 bytes total
- 3x 4-byte floats (big-endian)
- Maps to AI1, AI2, AI3

### Format 2 (fPort 2): Three Integers
- 6 bytes total
- 3x 2-byte unsigned integers (big-endian)
- Values scaled by 100 (e.g., 500 = 5.00 meters)

### Format 10 (fPort 10): Cayenne LPP
- Variable length
- Standard Cayenne Low Power Payload format
- Supports multiple sensor types

## Configuration

Set these environment variables:

```bash
LORAWAN_ENABLED=True
CHIRPSTACK_MQTT_BROKER=127.0.0.1
CHIRPSTACK_MQTT_PORT=1883
CHIRPSTACK_MQTT_USER=chirpstack_user
CHIRPSTACK_MQTT_PASSWORD=secure_password
CHIRPSTACK_APPLICATION_ID=your_application_id
```

## Adding Custom Payload Formats

Edit `decoder.py` and add a new method:

```python
def _decode_format_3(self, payload: bytes) -> Dict[str, float]:
    # Your custom decoding logic
    pass
```

Then update the `decode()` method to handle the new fPort.
```

---

### 4. Update Management Command

#### File: `ingestion/management/commands/run_mqtt_listeners.py`

Add LoRaWAN listener to the available gateways:

```python
"""
Management command to run MQTT listeners for all gateways.
"""

import time
import logging
import sys
from django.core.management.base import BaseCommand
from django.conf import settings

# Import gateway listeners
from ingestion.gateway_9YA123F0TFZ69A7T.listener import Gateway9YA123F0TFZ69A7TListener
from ingestion.gateway_AZ805X1845U5C7DL.listener import GatewayAZ805X1845U5C7DLListener
from ingestion.gateway_lorawan.listener import LoRaWANListener  # NEW


logger = logging.getLogger('ingestion')


class Command(BaseCommand):
    help = 'Run MQTT listeners for configured gateways'

    def add_arguments(self, parser):
        parser.add_argument(
            '--gateway',
            type=str,
            help='Run specific gateway listener (9YA123F0TFZ69A7T, AZ805X1845U5C7DL, LORAWAN)',
        )
        parser.add_argument(
            '--list',
            action='store_true',
            help='List available gateway listeners',
        )

    def handle(self, *args, **options):
        # Available gateway listeners
        listeners = {
            '9YA123F0TFZ69A7T': Gateway9YA123F0TFZ69A7TListener,
            'AZ805X1845U5C7DL': GatewayAZ805X1845U5C7DLListener,
        }
        
        # Add LoRaWAN listener if enabled
        if settings.MQTT_CONFIG.get('LORAWAN_ENABLED', False):
            listeners['LORAWAN'] = LoRaWANListener
            logger.info("LoRaWAN gateway listener enabled")

        # List available listeners
        if options['list']:
            self.stdout.write("Available gateway listeners:")
            for gateway_id in listeners.keys():
                status = "✓" if gateway_id in listeners else "✗"
                self.stdout.write(f"  {status} {gateway_id}")
            return

        # Run specific gateway
        if options['gateway']:
            gateway_id = options['gateway'].upper()
            if gateway_id not in listeners:
                self.stderr.write(f"Unknown gateway: {gateway_id}")
                self.stderr.write(f"Available: {', '.join(listeners.keys())}")
                sys.exit(1)
            
            listener_class = listeners[gateway_id]
            self.stdout.write(f"Starting listener for gateway: {gateway_id}")
            self._run_single_listener(listener_class())
            return

        # Run all listeners
        self.stdout.write(f"Starting all {len(listeners)} gateway listeners...")
        instances = [listener_class() for listener_class in listeners.values()]
        self._run_all_listeners(instances)

    def _run_single_listener(self, listener):
        """Run a single listener."""
        try:
            listener.connect_mqtt()
            listener.start()
            logger.info(f"Listener for {listener.gateway_id} started successfully")
            
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            logger.info("Stopping listener...")
            listener.stop()
        except Exception as e:
            logger.error(f"Listener error: {e}", exc_info=True)
            sys.exit(1)

    def _run_all_listeners(self, listeners):
        """Run multiple listeners concurrently."""
        try:
            # Start all listeners
            for listener in listeners:
                listener.connect_mqtt()
                listener.start()
                logger.info(f"Listener for {listener.gateway_id} started")
            
            self.stdout.write(self.style.SUCCESS(
                f"All {len(listeners)} listeners running. Press Ctrl+C to stop."
            ))
            
            # Keep running
            while True:
                time.sleep(1)
                
        except KeyboardInterrupt:
            logger.info("\nStopping all listeners...")
            for listener in listeners:
                listener.stop()
            self.stdout.write("All listeners stopped.")
        except Exception as e:
            logger.error(f"Fatal error: {e}", exc_info=True)
            for listener in listeners:
                listener.stop()
            sys.exit(1)
```

---

### 5. User Account Setup

Create a management command or Django shell script to set up the LoRaWAN user:

#### File: `ingestion/management/commands/setup_lorawan_user.py` (NEW)

```python
"""
Management command to set up LoRaWAN gateway user account.
"""

from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from django.conf import settings
from rest_framework.authtoken.models import Token
from api.models import UserProfile, Device
import secrets
import string


class Command(BaseCommand):
    help = 'Set up LoRaWAN gateway user account and device'

    def add_arguments(self, parser):
        parser.add_argument(
            '--email',
            type=str,
            default='lorawan@yourdomain.com',
            help='Email for LoRaWAN user',
        )
        parser.add_argument(
            '--reset',
            action='store_true',
            help='Reset existing user password',
        )

    def handle(self, *args, **options):
        email = options['email']
        username = 'lorawan_gateway'
        
        # Generate secure password
        password = ''.join(secrets.choice(string.ascii_letters + string.digits + string.punctuation) 
                          for _ in range(32))
        
        # Create or get user
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                'email': email,
                'is_staff': False,
                'is_active': True,
            }
        )
        
        if created or options['reset']:
            user.set_password(password)
            user.save()
            action = "Created" if created else "Reset password for"
            self.stdout.write(self.style.SUCCESS(f"{action} user: {username}"))
        else:
            self.stdout.write(self.style.WARNING(f"User {username} already exists. Use --reset to reset password."))
        
        # Create or get profile
        profile, profile_created = UserProfile.objects.get_or_create(
            user=user,
            defaults={
                'entity_name': 'LoRaWAN Gateway Operations',
                'contact': '+1234567890',
                'location': 'Coverage Area',
                'representative': 'System Administrator',
                'address': 'LoRaWAN Network',
                'is_email_verified': True,
            }
        )
        
        if profile_created:
            self.stdout.write(self.style.SUCCESS("Created user profile"))
        
        # Create or get auth token
        token, token_created = Token.objects.get_or_create(user=user)
        
        # Create or get device
        gateway_id = settings.MQTT_CONFIG.get('LORAWAN_GATEWAY_ID', 'LORAWAN_GATEWAY')
        device, device_created = Device.objects.get_or_create(
            gateway_id=gateway_id,
            defaults={
                'name': 'ChirpStack LoRaWAN Gateway',
                'description': 'LoRaWAN sensors via ChirpStack network server',
                'location': 'LoRaWAN Coverage Area',
                'is_active': True,
                'ai1_tank_height': 10.0,
                'ai2_tank_height': 10.0,
                'ai3_tank_height': 10.0,
                'ai1_tank_radius': 1.0,
                'ai2_tank_radius': 1.0,
                'ai3_tank_radius': 1.0,
            }
        )
        
        if device_created:
            self.stdout.write(self.style.SUCCESS(f"Created device: {gateway_id}"))
        
        # Display credentials
        self.stdout.write("\n" + "="*60)
        self.stdout.write(self.style.SUCCESS("LoRaWAN Gateway User Setup Complete"))
        self.stdout.write("="*60)
        self.stdout.write(f"Username: {username}")
        self.stdout.write(f"Email: {email}")
        self.stdout.write(f"Password: {password}")
        self.stdout.write(f"API Token: {token.key}")
        self.stdout.write(f"Gateway ID: {gateway_id}")
        self.stdout.write("="*60)
        self.stdout.write("\nStore these credentials securely!")
```

---

### 6. API Filtering for Multi-Tenancy

#### File: `api/views.py`

Add user-based filtering:

```python
def get_queryset(self):
    """Filter queryset based on user permissions."""
    user = self.request.user
    queryset = super().get_queryset()
    
    if user.is_staff:
        # Admin users see all devices
        return queryset
    else:
        # Regular users only see their assigned devices
        # Option 1: Filter by user's profile
        user_gateway_ids = self.get_user_gateway_ids(user)
        return queryset.filter(gateway_id__in=user_gateway_ids)

def get_user_gateway_ids(self, user):
    """Get gateway IDs accessible to this user."""
    # Implement your logic here
    # Could be based on UserProfile, Device ownership, etc.
    # For now, return devices where user is linked
    devices = Device.objects.filter(
        # Add your filtering logic
        is_active=True
    )
    return list(devices.values_list('gateway_id', flat=True))
```

---

## Deployment Steps

### Step 1: Install Dependencies

```bash
# Install PostgreSQL
sudo apt update
sudo apt install postgresql postgresql-contrib

# Start PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Install Python PostgreSQL driver
pip install psycopg2-binary

# Update requirements
pip install -r requirements.txt
```

### Step 2: Set Up PostgreSQL Database

```bash
# Create ChirpStack database and user
sudo -u postgres psql << EOF
CREATE DATABASE chirpstack;
CREATE USER chirpstack WITH PASSWORD 'chirpstack_secure_password';
GRANT ALL PRIVILEGES ON DATABASE chirpstack TO chirpstack;
\q
EOF
```

### Step 3: Install ChirpStack with Docker

Create `docker-compose.yml`:

```yaml
version: "3"

services:
  chirpstack:
    image: chirpstack/chirpstack:4
    command: -c /etc/chirpstack
    restart: unless-stopped
    volumes:
      - ./chirpstack-config:/etc/chirpstack
      - chirpstack-data:/var/lib/chirpstack
    ports:
      - "8080:8080"   # Web UI
    depends_on:
      - postgres
      - mosquitto
    environment:
      - POSTGRESQL_HOST=postgres
      - POSTGRESQL_PORT=5432
      - POSTGRESQL_USER=chirpstack
      - POSTGRESQL_PASSWORD=chirpstack_secure_password
      - POSTGRESQL_DATABASE=chirpstack
      - REDIS_HOST=redis
      - MQTT_BROKER_HOST=mosquitto
      - MQTT_BROKER_PORT=1883

  postgres:
    image: postgres:14-alpine
    restart: unless-stopped
    volumes:
      - postgres-data:/var/lib/postgresql/data
    environment:
      - POSTGRES_DB=chirpstack
      - POSTGRES_USER=chirpstack
      - POSTGRES_PASSWORD=chirpstack_secure_password

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    volumes:
      - redis-data:/data

  mosquitto:
    image: eclipse-mosquitto:2
    restart: unless-stopped
    ports:
      - "1883:1883"
      - "9001:9001"
    volumes:
      - ./mosquitto/config:/mosquitto/config
      - mosquitto-data:/mosquitto/data
      - mosquitto-logs:/mosquitto/log

volumes:
  postgres-data:
  redis-data:
  chirpstack-data:
  mosquitto-data:
  mosquitto-logs:
```

Create `mosquitto/config/mosquitto.conf`:

```conf
listener 1883
allow_anonymous false
password_file /mosquitto/config/passwd

# WebSocket listener
listener 9001
protocol websockets
allow_anonymous false
password_file /mosquitto/config/passwd
```

Create MQTT users:

```bash
# Create mosquitto password file
mkdir -p mosquitto/config
docker run -it --rm -v $(pwd)/mosquitto/config:/config eclipse-mosquitto:2 \
  mosquitto_passwd -c /config/passwd chirpstack_mqtt

# Start services
docker-compose up -d
```

### Step 4: Configure Django

```bash
# Update .env file with ChirpStack settings
cat >> .env << EOF

# ChirpStack PostgreSQL
CHIRPSTACK_DB_NAME=chirpstack
CHIRPSTACK_DB_USER=chirpstack
CHIRPSTACK_DB_PASSWORD=chirpstack_secure_password
CHIRPSTACK_DB_HOST=127.0.0.1
CHIRPSTACK_DB_PORT=5432

# ChirpStack MQTT
LORAWAN_ENABLED=True
CHIRPSTACK_MQTT_BROKER=127.0.0.1
CHIRPSTACK_MQTT_PORT=1883
CHIRPSTACK_MQTT_USER=chirpstack_mqtt
CHIRPSTACK_MQTT_PASSWORD=your_secure_password
CHIRPSTACK_APPLICATION_ID=your_app_id_from_chirpstack
LORAWAN_GATEWAY_ID=LORAWAN_GATEWAY
EOF

# Run migrations
python manage.py migrate

# Set up LoRaWAN user
python manage.py setup_lorawan_user --email lorawan@yourdomain.com
```

### Step 5: Configure ChirpStack

1. Access ChirpStack Web UI: `http://your-server:8080`
2. Default credentials: admin / admin
3. Create a new application
4. Note the Application ID and add to `.env`
5. Add LoRaWAN gateway in ChirpStack UI
6. Register end devices (sensors)

### Step 6: Start Services

```bash
# Start Daphne (Django Channels)
daphne -b 0.0.0.0 -p 8001 hydrocloud.asgi:application &

# Start all MQTT listeners (including LoRaWAN)
python manage.py run_mqtt_listeners &

# Or use existing start script
./start_all.sh
```

### Step 7: Verify Integration

```bash
# Check if LoRaWAN listener is running
python manage.py run_mqtt_listeners --list

# Monitor logs
tail -f logs/*.log

# Test API
curl -H "Authorization: Token <your_token>" \
  http://localhost:8001/api/latest/?gateway=LORAWAN_GATEWAY
```

---

## Security Considerations

### 1. Database Security

**PostgreSQL Isolation:**
- ChirpStack PostgreSQL should be on separate instance in production
- Django should have READ-ONLY access to ChirpStack DB
- Use separate database users with minimal privileges

```sql
-- Create read-only user for Django
CREATE USER django_readonly WITH PASSWORD 'readonly_password';
GRANT CONNECT ON DATABASE chirpstack TO django_readonly;
GRANT USAGE ON SCHEMA public TO django_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO django_readonly;
```

### 2. MQTT Security

**ChirpStack MQTT:**
- Use strong passwords for MQTT users
- Enable TLS/SSL for MQTT connections in production
- Separate MQTT user for Django listener
- Use ACLs to restrict topic access

```conf
# mosquitto ACL example
user chirpstack_mqtt
topic read application/#
topic write application/#

user django_listener
topic read application/+/device/+/event/up
```

### 3. API Security

**User Authentication:**
- Use token-based authentication for API access
- Rotate tokens regularly
- Implement rate limiting per user
- Use HTTPS in production

**Data Access Control:**
```python
# Ensure users only access their own data
class DeviceViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            return Device.objects.all()
        # Filter by user's assigned devices
        return Device.objects.filter(
            owner=user  # Add ownership field to Device model
        )
```

### 4. LoRaWAN Security

**Network Security:**
- Use unique AppKeys for each device
- Enable frame counter checks
- Monitor for replay attacks
- Regularly update device firmware

### 5. Environment Variables

**Never commit secrets to Git:**
```bash
# Add to .gitignore
.env
.env.*
*.key
*.pem
```

**Use secrets management:**
- Consider using Django's built-in secrets module
- Use environment-specific configs
- Rotate credentials regularly

---

## Testing Strategy

### Unit Tests

#### File: `ingestion/gateway_lorawan/tests/test_decoder.py`

```python
"""
Unit tests for LoRaWAN payload decoder.
"""

from django.test import TestCase
from ingestion.gateway_lorawan.decoder import LoRaWANPayloadDecoder


class PayloadDecoderTestCase(TestCase):
    def setUp(self):
        self.decoder = LoRaWANPayloadDecoder()
    
    def test_decode_format_1(self):
        """Test decoding 3 floats (12 bytes)"""
        # 1.0, 2.0, 3.0 in big-endian floats
        payload = bytes.fromhex('3f800000400000004040000')
        result = self.decoder.decode(payload, f_port=1)
        
        self.assertIn('AI1', result)
        self.assertIn('AI2', result)
        self.assertIn('AI3', result)
        self.assertAlmostEqual(result['AI1'], 1.0, places=2)
        self.assertAlmostEqual(result['AI2'], 2.0, places=2)
        self.assertAlmostEqual(result['AI3'], 3.0, places=2)
    
    def test_decode_format_2(self):
        """Test decoding 3 integers (6 bytes)"""
        # 500, 1000, 1500 as unsigned shorts
        payload = bytes.fromhex('01f403e805dc')
        result = self.decoder.decode(payload, f_port=2)
        
        self.assertEqual(result['AI1'], 5.0)
        self.assertEqual(result['AI2'], 10.0)
        self.assertEqual(result['AI3'], 15.0)
    
    def test_cayenne_lpp(self):
        """Test Cayenne LPP format"""
        # Channel 1, Analog Input, value 200 (2.00)
        payload = bytes.fromhex('010200c8')
        result = self.decoder.decode(payload, f_port=10)
        
        self.assertIn('AI1', result)
        self.assertAlmostEqual(result['AI1'], 2.0, places=2)
```

#### File: `ingestion/gateway_lorawan/tests/test_listener.py`

```python
"""
Unit tests for LoRaWAN listener.
"""

import json
import base64
from django.test import TestCase
from unittest.mock import Mock, patch
from ingestion.gateway_lorawan.listener import LoRaWANListener


class LoRaWANListenerTestCase(TestCase):
    def setUp(self):
        self.listener = LoRaWANListener()
    
    def test_parse_chirpstack_message(self):
        """Test parsing ChirpStack uplink message"""
        # Sample ChirpStack message
        payload = bytes.fromhex('3f8000004000000040400000')  # 1.0, 2.0, 3.0
        payload_b64 = base64.b64encode(payload).decode('utf-8')
        
        message = {
            'deviceInfo': {
                'devEui': '0123456789abcdef',
                'deviceName': 'Test-Sensor-001',
            },
            'fPort': 1,
            'fCnt': 42,
            'data': payload_b64,
            'time': '2026-02-06T10:30:00Z',
        }
        
        readings = self.listener.parse_message(message)
        
        self.assertEqual(len(readings), 3)
        self.assertTrue(any(r['channel'] == 'AI1' for r in readings))
        self.assertTrue(any(r['channel'] == 'AI2' for r in readings))
        self.assertTrue(any(r['channel'] == 'AI3' for r in readings))
    
    def test_parse_empty_payload(self):
        """Test handling empty payload"""
        message = {
            'deviceInfo': {'devEui': '0123456789abcdef'},
            'data': '',
        }
        
        readings = self.listener.parse_message(message)
        self.assertEqual(len(readings), 0)
```

### Integration Tests

```bash
# Run all tests
python manage.py test ingestion.gateway_lorawan.tests

# Run specific test
python manage.py test ingestion.gateway_lorawan.tests.test_decoder
```

### End-to-End Testing

1. **Simulate LoRaWAN Uplink:**
```python
# test_scripts/simulate_lorawan_uplink.py
import paho.mqtt.client as mqtt
import json
import base64

broker = "127.0.0.1"
port = 1883

# Create test payload (3 floats: 5.0, 7.5, 3.2)
import struct
payload = struct.pack('>fff', 5.0, 7.5, 3.2)
payload_b64 = base64.b64encode(payload).decode('utf-8')

message = {
    "deviceInfo": {
        "devEui": "test123456789abc",
        "deviceName": "Test-Sensor",
    },
    "fPort": 1,
    "data": payload_b64,
    "time": "2026-02-06T12:00:00Z",
}

client = mqtt.Client()
client.connect(broker, port)
client.publish("application/test_app/device/test123456789abc/event/up", 
               json.dumps(message))
client.disconnect()
```

2. **Verify Database Storage:**
```bash
python manage.py shell
>>> from api.models import GatewayMessage, AnalogueReading
>>> GatewayMessage.objects.filter(gateway_id__contains='LORAWAN').latest('received_at')
>>> AnalogueReading.objects.filter(gateway_id__contains='LORAWAN').order_by('-received_at')[:10]
```

---

## Rollback Plan

### If Integration Fails

1. **Disable LoRaWAN Listener:**
```bash
# In .env
LORAWAN_ENABLED=False

# Restart services
./stop_all.sh
./start_all.sh
```

2. **Database Rollback:**
```bash
# MySQL rollback (if migrations were run)
python manage.py migrate api <previous_migration_number>

# Remove PostgreSQL if needed
sudo -u postgres psql -c "DROP DATABASE chirpstack;"
```

3. **Remove LoRaWAN User:**
```python
from django.contrib.auth.models import User
User.objects.filter(username='lorawan_gateway').delete()
```

4. **Stop ChirpStack:**
```bash
docker-compose down
docker volume rm $(docker volume ls -q | grep chirpstack)
```

### Backup Before Deployment

```bash
# Backup MySQL database
mysqldump -u root -p hydrocloud > backup_$(date +%Y%m%d_%H%M%S).sql

# Backup configuration
tar -czf config_backup_$(date +%Y%m%d_%H%M%S).tar.gz \
  hydrocloud/settings.py \
  .env \
  requirements.txt
```

---

## Maintenance & Monitoring

### Monitoring Checklist

1. **Gateway Status:**
```python
# Check if LoRaWAN listener is connected
from api.models import GatewayStatus
GatewayStatus.objects.filter(gateway_id='LORAWAN_GATEWAY').latest('last_seen')
```

2. **Message Rate:**
```python
# Check message ingestion rate
from api.models import GatewayMessage
from django.utils import timezone
from datetime import timedelta

one_hour_ago = timezone.now() - timedelta(hours=1)
message_count = GatewayMessage.objects.filter(
    gateway_id__contains='LORAWAN',
    received_at__gte=one_hour_ago
).count()
print(f"Messages in last hour: {message_count}")
```

3. **Database Health:**
```bash
# Check PostgreSQL connection
psql -U chirpstack -d chirpstack -c "SELECT version();"

# Check MySQL connection
mysql -u root -p -e "USE hydrocloud; SHOW TABLES;"
```

### Log Monitoring

```bash
# Monitor real-time logs
tail -f logs/ingestion.log | grep -i lorawan

# Check for errors
grep -i "error\|exception" logs/ingestion.log | grep -i lorawan
```

### Performance Metrics

- **Target Latency:** < 2 seconds from sensor to database
- **Message Loss:** < 0.1%
- **Database Write Rate:** > 100 messages/second
- **API Response Time:** < 200ms for /api/latest/

### Alerting

Set up alerts for:
- LoRaWAN listener disconnection
- High message drop rate
- PostgreSQL connection failures
- Payload decoding errors
- Disk space for log files

---

## Appendix

### A. Environment Variables Reference

| Variable | Default | Description |
|----------|---------|-------------|
| `LORAWAN_ENABLED` | `False` | Enable/disable LoRaWAN integration |
| `LORAWAN_GATEWAY_ID` | `LORAWAN_GATEWAY` | Gateway identifier for LoRaWAN devices |
| `CHIRPSTACK_MQTT_BROKER` | `127.0.0.1` | ChirpStack MQTT broker address |
| `CHIRPSTACK_MQTT_PORT` | `1883` | ChirpStack MQTT broker port |
| `CHIRPSTACK_MQTT_USER` | `` | MQTT username |
| `CHIRPSTACK_MQTT_PASSWORD` | `` | MQTT password |
| `CHIRPSTACK_APPLICATION_ID` | `` | ChirpStack application ID |
| `CHIRPSTACK_DB_NAME` | `chirpstack` | PostgreSQL database name |
| `CHIRPSTACK_DB_USER` | `chirpstack` | PostgreSQL username |
| `CHIRPSTACK_DB_PASSWORD` | `` | PostgreSQL password |
| `CHIRPSTACK_DB_HOST` | `127.0.0.1` | PostgreSQL host |
| `CHIRPSTACK_DB_PORT` | `5432` | PostgreSQL port |

### B. ChirpStack Topics Reference

| Topic Pattern | Direction | Description |
|---------------|-----------|-------------|
| `application/{app_id}/device/{dev_eui}/event/up` | → Django | Device uplink data |
| `application/{app_id}/device/{dev_eui}/event/status` | → Django | Device status |
| `application/{app_id}/device/{dev_eui}/event/join` | → Django | Device join |
| `application/{app_id}/device/{dev_eui}/command/down` | Django → | Downlink command |

### C. Useful Commands

```bash
# List available gateway listeners
python manage.py run_mqtt_listeners --list

# Run only LoRaWAN listener
python manage.py run_mqtt_listeners --gateway LORAWAN

# Setup LoRaWAN user
python manage.py setup_lorawan_user

# Check database connections
python manage.py dbshell  # MySQL
PGPASSWORD=chirpstack psql -U chirpstack -d chirpstack  # PostgreSQL

# View recent LoRaWAN messages
python manage.py shell -c "from api.models import GatewayMessage; \
  print(GatewayMessage.objects.filter(gateway_id__contains='LORAWAN').order_by('-received_at')[:10])"
```

### D. Troubleshooting Guide

**Problem: LoRaWAN listener not connecting to MQTT**
- Check `CHIRPSTACK_MQTT_BROKER` and credentials in `.env`
- Verify mosquitto is running: `docker-compose ps`
- Check MQTT logs: `docker-compose logs mosquitto`

**Problem: Payload decoding errors**
- Verify fPort configuration
- Check payload format in `decoder.py`
- Enable debug logging: `LOGGING['loggers']['ingestion']['level'] = 'DEBUG'`

**Problem: No data in database**
- Check listener is running: `ps aux | grep mqtt_listeners`
- Verify device is sending data in ChirpStack UI
- Check database write permissions
- Review logs for errors

**Problem: ChirpStack can't connect to PostgreSQL**
- Verify PostgreSQL is running: `sudo systemctl status postgresql`
- Check database credentials in docker-compose.yml
- Test connection: `psql -U chirpstack -d chirpstack -h localhost`

---

## Conclusion

This integration plan provides a complete, production-ready solution for adding ChirpStack LoRaWAN support to your HydroCloud Django backend. The architecture maintains separation of concerns, follows existing patterns, and scales to support multiple LoRaWAN gateways and thousands of sensor devices.

**Next Steps:**
1. Review and approve this plan
2. Schedule deployment window
3. Set up staging environment
4. Execute Phase 1-6 implementation
5. Conduct thorough testing
6. Deploy to production
7. Monitor and optimize

For questions or support, refer to:
- ChirpStack Documentation: https://www.chirpstack.io/docs/
- Django Multi-DB: https://docs.djangoproject.com/en/stable/topics/db/multi-db/
- LoRaWAN Specification: https://lora-alliance.org/resource_hub/lorawan-specification/

---

**Document End**
