# HydroCloud Masvingo — Mobile App API Reference

> Radar water-level monitoring platform.
> All REST endpoints are prefixed with the base URL below.
> Dates are ISO 8601 UTC unless noted. Numeric water levels are in **metres**, volumes in **litres**.

---

## Table of Contents

1. [Base URL & Headers](#1-base-url--headers)
2. [Authentication](#2-authentication)
   - [Login](#21-login)
   - [Logout](#22-logout)
   - [MFA Verification](#23-mfa-verification)
3. [Account](#3-account)
4. [Devices](#4-devices)
5. [Readings](#5-readings)
   - [Latest Reading](#51-latest-reading)
   - [Reading History](#52-reading-history)
   - [Calibrated Readings](#53-calibrated-readings)
6. [Alarms](#6-alarms)
   - [Alarm Config](#61-alarm-config)
   - [Alarm Events](#62-alarm-events)
   - [Alarm Summary](#63-alarm-summary)
   - [Alarm Recipients](#64-alarm-recipients)
7. [Gateway Status](#7-gateway-status)
8. [User Settings](#8-user-settings)
9. [Dashboard](#9-dashboard)
10. [Real-time WebSocket](#10-real-time-websocket)
    - [Readings Stream](#101-readings-stream)
    - [Gateway Status Stream](#102-gateway-status-stream)
11. [Error Responses](#11-error-responses)
12. [Key Formulas](#12-key-formulas)
13. [Environment / Config Reference](#13-environment--config-reference)

---

## 1. Base URL & Headers

```
Base URL:  https://chirongo.com/api
WebSocket: wss://chirongo.com/ws
```

Every authenticated request **must** include:

```
Authorization: Token <token>
Content-Type:  application/json
Accept:        application/json
```

---

## 2. Authentication

> Accounts are created by administrators only. The mobile app exposes login only.

### 2.1 Login

```
POST /api/auth/login
```

**No auth required.**

**Request body:**

| Field | Type | Required |
|-------|------|----------|
| `email` | string | Yes |
| `password` | string | Yes |

```json
{
  "email": "ops@masvingo-water.co.zw",
  "password": "Secure@2024"
}
```

**Response `200 OK` — Normal user:**

```json
{
  "token": "abc123def456...",
  "mfa_required": false,
  "must_change_password": false,
  "user": {
    "id": 1,
    "email": "ops@masvingo-water.co.zw",
    "username": "ops@masvingo-water.co.zw",
    "first_name": "Tendai",
    "last_name": "Moyo",
    "is_admin": false,
    "entity_name": "Masvingo Water Authority",
    "project": "masvingo",
    "is_verified": true
  }
}
```

**Response `200 OK` — Admin with MFA enabled:**

```json
{
  "token": null,
  "mfa_required": true,
  "mfa_challenge_id": "xyz789...",
  "must_change_password": false,
  "user": {
    "id": 2,
    "email": "admin@example.com",
    "is_admin": true
  }
}
```

> Store the `token` in secure device storage (e.g., Android Keystore / iOS Keychain).
> If `mfa_required` is `true`, proceed to [§2.5](#25-mfa-verification).
> If `must_change_password` is `true`, redirect to a change-password screen before allowing access.

---

### 2.2 Logout

```
POST /api/auth/logout
```

**Auth required.**

**Request body:** _(empty)_

**Response `200 OK`:**

```json
{ "detail": "Logged out." }
```

---

### 2.3 MFA Verification

```
POST /api/auth/mfa/verify
```

**No auth required.** Use `mfa_challenge_id` from the login response.

```json
{
  "challenge_id": "xyz789...",
  "code": "123456"
}
```

> `code` may be a 6-digit TOTP code or a recovery code.

**Response `200 OK`:**

```json
{
  "token": "abc123def456...",
  "user": { "id": 2, "email": "admin@example.com", "is_admin": true }
}
```

---

### 2.4 Change Password

```
POST /api/account/password
```

**Auth required.**

```json
{
  "current_password": "OldPassword1",
  "new_password": "NewSecure@2024"
}
```

**Response `200 OK`:**

```json
{ "token": "newtoken987...", "detail": "Password changed." }
```

> The old token is invalidated. Update stored credentials with the new token.

---

## 3. Account

### Get Current User

```
GET /api/account/me
```

**Auth required.**

**Response `200 OK`:**

```json
{
  "id": 1,
  "username": "ops@masvingo-water.co.zw",
  "first_name": "Tendai",
  "last_name": "Moyo",
  "email": "ops@masvingo-water.co.zw",
  "entity_name": "Masvingo Water Authority",
  "contact": "0392 123 456",
  "location": "Masvingo",
  "representative": "Tendai Moyo",
  "address": "4 Hughes St, Masvingo",
  "project": "masvingo",
  "is_verified": true,
  "is_admin": false
}
```

### Update Current User

```
PATCH /api/account/me
```

**Auth required.** Send only the fields you want to update.

```json
{
  "first_name": "Tendai",
  "contact": "0392 999 888"
}
```

**Response `200 OK`:** Returns updated user object (same schema as GET).

---

## 4. Devices

Devices correspond to radar gateway units deployed at water sites.

### List Devices

```
GET /api/devices/devices
```

**Auth required.**

**Response `200 OK`:**

```json
[
  {
    "id": 1,
    "name": "Mtirikwi Dam — Tank A",
    "gateway_id": "9YA123F0TFZ69A7T",
    "description": "Primary storage tank",
    "location": "Lake Mutirikwi, Masvingo",
    "is_active": true,

    "ai1_tank_height": 10.0,
    "ai1_tank_radius": 2.5,
    "ai2_tank_height": 8.0,
    "ai2_tank_radius": 1.5,
    "ai3_tank_height": 6.0,
    "ai3_tank_radius": 1.0,

    "ai1_invert_level_alarm": 0.5,
    "ai1_full_supply_alarm": 9.5,
    "ai2_invert_level_alarm": 0.3,
    "ai2_full_supply_alarm": 7.8,
    "ai3_invert_level_alarm": null,
    "ai3_full_supply_alarm": null,

    "ai1_alarm_reminder_interval_seconds": 3600,
    "ai2_alarm_reminder_interval_seconds": null,
    "ai3_alarm_reminder_interval_seconds": null,

    "created_at": "2024-01-14T23:12:00Z",
    "updated_at": "2024-03-19T10:30:00Z",
    "is_online": true,
    "last_seen": "2024-03-19T10:25:00Z"
  }
]
```

**Field reference:**

| Field | Description |
|-------|-------------|
| `gateway_id` | Unique hardware identifier for the radar gateway |
| `ai1` / `ai2` / `ai3` | Three analogue sensor channels (4–20 mA radar) |
| `ai*_tank_height` | Full depth of tank in metres (used for calibration) |
| `ai*_tank_radius` | Radius of cylindrical tank in metres (used for volume) |
| `ai*_invert_level_alarm` | Low-level alarm threshold (metres) |
| `ai*_full_supply_alarm` | High-level alarm threshold (metres) |
| `ai*_alarm_reminder_interval_seconds` | How often to re-send alarm emails (null = once only) |
| `is_online` | `true` if last message was within the offline threshold |

### Get Single Device

```
GET /api/devices/devices/<device_id>
```

Returns the same schema as a single item above.

### Create Device

```
POST /api/devices/devices
```

**Auth required.** Body uses same fields as the device object (omit read-only: `id`, `created_at`, `updated_at`, `is_online`, `last_seen`).

### Update Device

```
PATCH /api/devices/devices/<device_id>
```

Send only changed fields.

### Delete Device

```
DELETE /api/devices/devices/<device_id>
```

**Response `204 No Content`**

### Batch Update Tank Calibration

```
POST /api/devices/tank-settings
```

Updates calibration and alarm settings for multiple sensors and sets alarm email recipients.

**Request body:**

```json
{
  "settings": {
    "9YA123F0TFZ69A7T_ai1": {
      "tankHeight": 10.0,
      "tankRadius": 2.5,
      "invertLevelAlarm": 0.5,
      "fullSupplyAlarm": 9.5,
      "alarmReminderIntervalSeconds": 3600
    },
    "9YA123F0TFZ69A7T_ai2": {
      "tankHeight": 8.0,
      "tankRadius": 1.5,
      "invertLevelAlarm": 0.3,
      "fullSupplyAlarm": 7.8,
      "alarmReminderIntervalSeconds": null
    }
  },
  "alarm_recipients": {
    "9YA123F0TFZ69A7T": ["ops@masvingo-water.co.zw", "alerts@example.com"]
  }
}
```

> Key format: `<gateway_id>_ai<N>` where N is 1, 2, or 3.

**Response `200 OK`:**

```json
{
  "detail": "Updated tank settings for 1 devices",
  "updated_gateways": ["9YA123F0TFZ69A7T"]
}
```

---

## 5. Readings

### 5.1 Latest Reading

```
GET /api/readings/latest
```

**No auth required.** Returns the most recent reading for a device.

**Query parameters:**

| Param | Type | Notes |
|-------|------|-------|
| `device_id` | integer | Use device database ID |
| `gateway_id` | string | Use hardware gateway ID |

Either `device_id` or `gateway_id` must be provided.

**Response `200 OK`:**

```json
{
  "device_id": 1,
  "gateway_id": "9YA123F0TFZ69A7T",
  "timestamp": "2024-03-19T10:25:00Z",
  "AI1": 4.50,
  "AI2": 3.20,
  "AI3": 7.80,
  "alarms": [
    {
      "ai_source": "AI1",
      "event_type": "invert_level",
      "triggered": true,
      "current_value": 0.30,
      "threshold": 0.50
    }
  ]
}
```

> `AI1`, `AI2`, `AI3` are water levels in metres after calibration.
> `alarms` is empty `[]` when no thresholds are breached.

---

### 5.2 Reading History

```
GET /api/readings/history
```

**Auth required.**

**Query parameters:**

| Param | Type | Required | Notes |
|-------|------|----------|-------|
| `device_id` | integer | Yes | Device database ID |
| `from` | ISO 8601 datetime | No | Start of range (UTC) |
| `to` | ISO 8601 datetime | No | End of range (UTC) |

**Example:**

```
GET /api/readings/history?device_id=1&from=2024-03-18T00:00:00Z&to=2024-03-19T00:00:00Z
```

**Response `200 OK`:**

```json
[
  {
    "id": 1001,
    "gateway_id": "9YA123F0TFZ69A7T",
    "device": 1,
    "received_at": "2024-03-18T06:00:00Z",
    "ai1": 4.50,
    "ai2": 3.20,
    "ai3": null,
    "parse_ok": true,
    "parse_error": null
  }
]
```

---

### 5.3 Calibrated Readings

```
GET /api/readings/calibrated
```

**Auth required.** Returns readings with computed volume for charting.

**Query parameters:**

| Param | Type | Required | Notes |
|-------|------|----------|-------|
| `gateway_id` | string | Yes | Hardware gateway ID |
| `channel` | string | Yes | `"I1"`, `"I2"`, or `"I3"` |
| `start_date` | `YYYY-MM-DD` | No | Inclusive start |
| `end_date` | `YYYY-MM-DD` | No | Inclusive end |

**Example:**

```
GET /api/readings/calibrated?gateway_id=9YA123F0TFZ69A7T&channel=I1&start_date=2024-03-01&end_date=2024-03-19
```

**Response `200 OK`:**

```json
[
  {
    "id": 501,
    "gateway_id": "9YA123F0TFZ69A7T",
    "channel": "I1",
    "sensor_name": "Mtirikwi Main Tank",
    "level_meters": 4.50,
    "volume_liters": 158904.25,
    "tank_height": 10.0,
    "tank_radius": 2.5,
    "raw_value": 11.2,
    "timestamp": "2024-03-19T10:25:00Z"
  }
]
```

---

## 6. Alarms

### 6.1 Alarm Config

**Get alarm config for a device:**

```
GET /api/alarms/config?device_id=<id>
```

**Auth required.**

**Response `200 OK`:**

```json
{
  "device": 1,
  "enabled": true,
  "ai_source": "AI1",
  "invert_level": 0.50,
  "full_supply": 9.50,
  "updated_at": "2024-03-19T10:30:00Z"
}
```

**Update alarm config:**

```
POST /api/alarms/config
PUT  /api/alarms/config
PATCH /api/alarms/config
```

```json
{
  "device": 1,
  "enabled": true,
  "ai_source": "AI1",
  "invert_level": 0.50,
  "full_supply": 9.50
}
```

---

### 6.2 Alarm Events

**List alarm events:**

```
GET /api/alarms/events
```

**Auth required.**

**Query parameters:**

| Param | Type | Notes |
|-------|------|-------|
| `device_id` | integer | Filter by device |
| `from` | ISO 8601 datetime | Start of range |
| `to` | ISO 8601 datetime | End of range |

**Response `200 OK`:**

```json
[
  {
    "id": 42,
    "device": 1,
    "gateway_id": "9YA123F0TFZ69A7T",
    "event_type": "invert_level",
    "triggered_at": "2024-03-19T10:00:00Z",
    "current_value": 0.30,
    "ai_source": "AI1",
    "acknowledged": false,
    "acknowledged_at": null
  }
]
```

**Event types:**

| Value | Meaning |
|-------|---------|
| `invert_level` | Water level fell below the low-level threshold |
| `full_supply` | Water level exceeded the high-level threshold |
| `gateway_offline` | No data received from gateway within the offline timeout |

**Acknowledge an alarm:**

```
POST /api/alarms/events/<event_id>/ack
```

**Response `200 OK`:**

```json
{
  "id": 42,
  "acknowledged": true,
  "acknowledged_at": "2024-03-19T10:05:00Z"
}
```

---

### 6.3 Alarm Summary

```
GET /api/alarms/summary?days=<1-31>
```

**Auth required.**

**Response `200 OK`:**

```json
{
  "window_days": 7,
  "start_date": "2024-03-13",
  "end_date": "2024-03-19",
  "distribution": {
    "communication_error": 2,
    "level_alarm": 15
  },
  "lifecycle": {
    "triggered_devices": 3,
    "resolved_recent_devices": 2,
    "historical_devices": 5,
    "monitoring_devices": 20,
    "total_devices": 30
  },
  "trend": [
    {
      "date": "2024-03-13",
      "weekday": "Thu",
      "triggered": 2,
      "resolved": 1,
      "active": 4
    }
  ]
}
```

> `trend` contains one entry per day in the window (oldest → newest).

---

### 6.4 Alarm Recipients

**List recipients:**

```
GET /api/alarms/recipients
GET /api/alarms/recipients?device_id=<id>
```

**Add recipient:**

```
POST /api/alarms/recipients
```

```json
{ "device": 1, "email": "alerts@masvingo-water.co.zw" }
```

**Delete recipient:**

```
DELETE /api/alarms/recipients/<recipient_id>
```

**Response `204 No Content`**

---

## 7. Gateway Status

### List All Gateways

```
GET /api/gateways/
```

**No auth required.**

**Response `200 OK`:**

```json
[
  {
    "gateway_id": "9YA123F0TFZ69A7T",
    "name": "Mtirikwi Site A",
    "last_seen": "2024-03-19T10:25:00Z",
    "message_count": 1250,
    "is_online": true,
    "latitude": -20.0758,
    "longitude": 30.8362,
    "location": "Lake Mutirikwi, Masvingo"
  }
]
```

> `is_online` is `true` when `last_seen` is within the offline threshold (configurable via `GATEWAY_OFFLINE_AFTER_SECONDS`, default 300 s).

### Update Gateway Metadata

```
PATCH /api/gateways/<gateway_id>
```

**Auth required.**

```json
{
  "name": "Mtirikwi Site A",
  "latitude": -20.0758,
  "longitude": 30.8362,
  "location": "Lake Mutirikwi, Masvingo"
}
```

---

## 8. User Settings

Stores user-specific display names and per-sensor calibration overrides. These settings are local to each logged-in user.

### Get Settings

```
GET /api/settings
```

**Auth required.**

**Response `200 OK`:**

```json
{
  "gateway_names": {
    "9YA123F0TFZ69A7T": "Site A Gateway",
    "AZ805X1845U5C7DL": "Site B Gateway"
  },
  "sensor_names": {
    "9YA123F0TFZ69A7T_I1": "Mtirikwi Main Tank",
    "9YA123F0TFZ69A7T_I2": "Secondary Reservoir"
  },
  "sensor_settings": {
    "9YA123F0TFZ69A7T_ai1": {
      "tankHeight": 10.0,
      "tankRadius": 2.5,
      "invertLevelAlarm": 0.5,
      "fullSupplyAlarm": 9.5
    }
  },
  "alarm_recipients": {
    "9YA123F0TFZ69A7T": ["ops@masvingo-water.co.zw"]
  }
}
```

### Update Settings

```
PUT /api/settings
PATCH /api/settings
```

Send the full settings object (or partial fields with PATCH).

---

## 9. Dashboard

### Daily Alert Activity

```
GET /api/dashboard/activity?days=<1-31>
```

**Auth required.** Returns daily alarm counts for sparklines / bar charts.

**Response `200 OK`:**

```json
[
  { "date": "2024-03-13", "count": 3 },
  { "date": "2024-03-14", "count": 1 }
]
```

### Gateway Signal Strength / Uptime

```
GET /api/dashboard/signal-strength?hours=<1-168>
```

**Auth required.** Returns uptime percentage per gateway.

**Response `200 OK`:**

```json
[
  {
    "gateway_id": "9YA123F0TFZ69A7T",
    "name": "Site A Gateway",
    "uptime_percent": 98.5
  }
]
```

### Volume Trend

```
GET /api/dashboard/volume-trend?days=<1-31>
```

**Auth required.** Returns aggregated volume stored per day across all tanks.

**Response `200 OK`:**

```json
[
  { "date": "2024-03-13", "total_volume_ml": 4580.25 },
  { "date": "2024-03-14", "total_volume_ml": 4612.10 }
]
```

> Volume values are in megalitres (ML).

---

## 10. Real-time WebSocket

Connect with a standard WebSocket client. The token must be passed as a query parameter.

```
wss://chirongo.com/ws/readings/?token=<auth-token>
wss://chirongo.com/ws/status/?token=<auth-token>
```

All messages are JSON. Send commands as JSON objects; receive events as JSON objects.

---

### 10.1 Readings Stream

```
wss://chirongo.com/ws/readings/
wss://chirongo.com/ws/readings/<device_id>/
wss://chirongo.com/ws/readings/<gateway_id>/
```

**On connect — server sends:**

```json
{ "event": "connected", "group": "readings_all" }
```

**Keepalive ping:**

Send:
```json
{ "command": "ping" }
```

Receive:
```json
{ "event": "pong" }
```

**Subscribe to a specific gateway:**

Send:
```json
{ "command": "subscribe", "gateway_id": "9YA123F0TFZ69A7T" }
```

Receive:
```json
{ "event": "subscribed", "group": "readings_9YA123F0TFZ69A7T" }
```

**Incoming reading event:**

```json
{
  "event": "reading",
  "gateway_id": "9YA123F0TFZ69A7T",
  "device_id": 1,
  "timestamp": "2024-03-19T10:25:00Z",
  "ai1": 4.50,
  "ai2": 3.20,
  "ai3": 7.80,
  "parse_ok": true
}
```

> `ai1`, `ai2`, `ai3` are water levels in metres.
> When `parse_ok` is `false`, the values may be `null` and a `parse_error` string is included.

---

### 10.2 Gateway Status Stream

```
wss://chirongo.com/ws/status/
```

**On connect — server sends:**

```json
{ "event": "connected", "message": "Subscribed to gateway status updates" }
```

**Incoming status event (pushed whenever a gateway goes online or offline):**

```json
{
  "event": "status",
  "gateway_id": "9YA123F0TFZ69A7T",
  "is_online": false,
  "last_seen": "2024-03-19T10:00:00Z"
}
```

---

## 11. Error Responses

All errors follow standard DRF conventions:

| HTTP Status | Meaning |
|-------------|---------|
| `400 Bad Request` | Validation error — body contains field-level errors |
| `401 Unauthorized` | Missing or invalid token |
| `403 Forbidden` | Authenticated but insufficient permissions |
| `404 Not Found` | Resource does not exist |
| `429 Too Many Requests` | Rate limited |
| `500 Internal Server Error` | Server-side error |

**Validation error shape:**

```json
{
  "email": ["This field is required."],
  "password": ["This field may not be blank."]
}
```

**Generic error shape:**

```json
{ "detail": "Authentication credentials were not provided." }
```

---

## 12. Key Formulas

The mobile app should apply these same formulas locally for display:

### mA → Water Level (4–20 mA radar sensor)

```
distance_m  = ((mA − 4) / 16) × tank_height_m
water_level_m = tank_height_m − distance_m
```

### Water Level → Volume (cylindrical tank)

```
volume_m³     = π × radius_m² × water_level_m
volume_litres = volume_m³ × 1000
```

### Fill Percentage

```
fill_percent = (water_level_m / tank_height_m) × 100
```

---

## 13. Environment / Config Reference

These are server-side settings relevant to mobile app behaviour:

| Setting | Default | Effect on mobile |
|---------|---------|-----------------|
| `GATEWAY_OFFLINE_AFTER_SECONDS` | `300` | Determines when `is_online` flips to `false` |
| `ALARM_REMINDER_INTERVAL_SECONDS` | _(varies)_ | How often email re-alerts are sent |
| `FRONTEND_URL` | — | Base URL used in email verification links (web only) |
| `TIMEZONE_OFFSET_HOURS` | `2` | Server offset from UTC (CAT = UTC+2); display times accordingly |

---

## Quick-Start Checklist for Mobile Integration

- [ ] `POST /api/auth/login` → store token securely
- [ ] Check `must_change_password`; redirect to password screen if `true`
- [ ] Check `mfa_required`; show TOTP screen and call `/api/auth/mfa/verify` if `true`
- [ ] `GET /api/devices/devices` → build device list / map markers
- [ ] `GET /api/readings/latest?gateway_id=...` → show current water levels per device
- [ ] Open `wss://chirongo.com/ws/readings/` → update levels in real time
- [ ] Open `wss://chirongo.com/ws/status/` → update online/offline badge in real time
- [ ] `GET /api/alarms/events` → show active alarm list with badge count
- [ ] `POST /api/alarms/events/<id>/ack` → allow operators to acknowledge alarms
- [ ] `GET /api/dashboard/activity?days=7` → render weekly alert chart
- [ ] `GET /api/dashboard/signal-strength?hours=24` → render gateway uptime widget
- [ ] `GET /api/readings/calibrated?...` → render historical level / volume charts
- [ ] `POST /api/auth/logout` → clear stored token on sign-out

---

*Generated 2026-03-19 — HydroCloud Masvingo Radar Water-Level Platform*
