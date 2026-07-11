# Chirongo Cloud API Documentation

**Base URL:** `https://chirongo.com/api`

**Authentication:** Token-based (include header: `Authorization: Token <your_token>`)

---

## Authentication Endpoints

### POST /api/auth/login
Login with email and password.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "yourpassword"
}
```

**Response (Success):**
```json
{
  "token": "abc123...",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "username": "user@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "entity_name": "Acme Corp",
    "is_admin": false
  },
  "must_change_password": false
}
```

**Response (MFA Required - Admin users):**
```json
{
  "mfa_required": true,
  "mfa_challenge_id": "uuid-string"
}
```

---

### POST /api/auth/register
Register a new user (if self-registration is enabled).

**Request:**
```json
{
  "email": "newuser@example.com",
  "password": "securepassword",
  "entity_name": "Company Name",
  "contact": "+1234567890",
  "location": "City, Country",
  "representative": "John Doe",
  "address": "123 Main St, City"
}
```

**Response:**
```json
{
  "message": "Registration successful! Please check your email for the verification code.",
  "email": "newuser@example.com",
  "requires_verification": true
}
```

---

### POST /api/auth/verify-email
Verify email with 6-digit code.

**Request:**
```json
{
  "email": "user@example.com",
  "code": "123456"
}
```

**Response:**
```json
{
  "message": "Email verified successfully",
  "token": "abc123...",
  "user": { ... }
}
```

---

### POST /api/auth/resend-verification
Resend verification code.

**Request:**
```json
{
  "email": "user@example.com"
}
```

---

### POST /api/auth/logout
Logout and invalidate token.

**Headers:** `Authorization: Token <token>`

**Response:**
```json
{
  "detail": "Logged out"
}
```

---

### POST /api/auth/mfa/verify
Verify MFA code for admin login.

**Request:**
```json
{
  "challenge_id": "uuid-string",
  "code": "123456"
}
```

---

## Account Endpoints

### GET /api/account/me
Get current user profile.

**Headers:** `Authorization: Token <token>`

**Response:**
```json
{
  "id": 1,
  "username": "user@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "email": "user@example.com",
  "entity_name": "Acme Corp",
  "contact": "+1234567890",
  "location": "City",
  "representative": "John Doe",
  "address": "123 Main St",
  "is_admin": false
}
```

---

### PATCH /api/account/me
Update user profile.

**Headers:** `Authorization: Token <token>`

**Request:**
```json
{
  "first_name": "Jane",
  "last_name": "Smith"
}
```

---

### POST /api/account/password
Change password.

**Headers:** `Authorization: Token <token>`

**Request:**
```json
{
  "old_password": "currentpassword",
  "new_password": "newpassword123"
}
```

**Response:**
```json
{
  "detail": "Password updated",
  "token": "new_token_here",
  "must_change_password": false
}
```

---

## Devices Endpoints

### GET /api/devices
List all devices.

**Headers:** `Authorization: Token <token>`

**Response:**
```json
[
  {
    "id": 1,
    "name": "Tank A",
    "gateway_id": "9YA123F0TFZ69A7T",
    "description": "Main water tank",
    "location": "Site 1",
    "is_active": true,
    "ai1_tank_height": 10.0,
    "ai2_tank_height": 10.0,
    "ai3_tank_height": 10.0,
    "ai1_tank_radius": 2.5,
    "ai2_tank_radius": 2.5,
    "ai3_tank_radius": 2.5,
    "ai1_invert_level_alarm": 1.0,
    "ai1_full_supply_alarm": 9.0,
    "is_online": true,
    "last_seen": "2026-01-24T10:30:00Z",
    "created_at": "2026-01-01T00:00:00Z",
    "updated_at": "2026-01-24T10:30:00Z"
  }
]
```

---

### GET /api/devices/{device_id}
Get single device details.

---

### PATCH /api/devices/{device_id}
Update device settings.

**Request:**
```json
{
  "name": "Updated Tank Name",
  "ai1_tank_height": 12.0,
  "ai1_invert_level_alarm": 1.5,
  "ai1_full_supply_alarm": 10.5
}
```

---

### POST /api/devices/tank-settings
Update tank settings for a device.

**Request:**
```json
{
  "device_id": 1,
  "ai1_tank_height": 10.0,
  "ai1_tank_radius": 2.5,
  "ai2_tank_height": 8.0,
  "ai2_tank_radius": 2.0
}
```

---

## Readings Endpoints

### GET /api/readings/latest
Get latest readings for all devices.

**Headers:** `Authorization: Token <token>`

**Query Params:**
- `gateway_id` (optional): Filter by gateway

**Response:**
```json
[
  {
    "id": 1234,
    "gateway_id": "9YA123F0TFZ69A7T",
    "device": { "id": 1, "name": "Tank A" },
    "received_at": "2026-01-24T10:30:00Z",
    "ai1": 7.25,
    "ai2": 5.10,
    "ai3": null
  }
]
```

---

### GET /api/readings/history
Get historical readings.

**Query Params:**
- `gateway_id` (required): Gateway ID
- `start` (optional): Start datetime (ISO format)
- `end` (optional): End datetime (ISO format)
- `channel` (optional): AI1, AI2, or AI3
- `page` (optional): Page number
- `page_size` (optional): Items per page (max 500)

**Response:**
```json
{
  "count": 1000,
  "next": "/api/readings/history?page=2",
  "previous": null,
  "results": [
    {
      "id": 1,
      "gateway_id": "9YA123F0TFZ69A7T",
      "received_at": "2026-01-24T10:30:00Z",
      "ai1": 7.25,
      "ai2": 5.10,
      "ai3": null
    }
  ]
}
```

---

### GET /api/readings/calibrated
Get calibrated readings with volume calculations.

**Query Params:**
- `gateway_id` (required): Gateway ID
- `channel` (optional): AI1, AI2, or AI3
- `start` (optional): Start datetime
- `end` (optional): End datetime

**Response:**
```json
{
  "results": [
    {
      "id": 1,
      "gateway_id": "9YA123F0TFZ69A7T",
      "channel": "AI1",
      "raw_value": 4.5,
      "level_meters": 7.25,
      "volume_liters": 142000.5,
      "received_at": "2026-01-24T10:30:00Z"
    }
  ]
}
```

---

## Alarms Endpoints

### GET /api/alarms/config
Get alarm configuration for all devices.

---

### POST /api/alarms/config
Create or update alarm configuration.

**Request:**
```json
{
  "device_id": 1,
  "enabled": true,
  "ai_source": "AI1",
  "invert_level": 1.0,
  "full_supply": 9.0
}
```

---

### GET /api/alarms/events
Get alarm events.

**Query Params:**
- `device_id` (optional): Filter by device
- `status` (optional): "active" or "acknowledged"
- `page`, `page_size` (optional): Pagination

**Response:**
```json
{
  "count": 10,
  "results": [
    {
      "id": 1,
      "device": { "id": 1, "name": "Tank A" },
      "ai_source": "AI1",
      "event_type": "LOW",
      "level_value": 0.8,
      "threshold": 1.0,
      "acknowledged": false,
      "acknowledged_by": null,
      "acknowledged_at": null,
      "created_at": "2026-01-24T09:00:00Z"
    }
  ]
}
```

---

### POST /api/alarms/events/{event_id}/ack
Acknowledge an alarm event.

**Response:**
```json
{
  "detail": "Alarm acknowledged"
}
```

---

### GET /api/alarms/summary
Get alarm summary counts.

**Response:**
```json
{
  "total_active": 3,
  "total_acknowledged": 15,
  "by_type": {
    "LOW": 2,
    "HIGH": 1
  }
}
```

---

### GET /api/alarms/recipients
List alarm notification recipients.

---

### POST /api/alarms/recipients
Add alarm notification recipient.

**Request:**
```json
{
  "device_id": 1,
  "email": "alert@example.com",
  "phone": "+1234567890",
  "notify_email": true,
  "notify_sms": false
}
```

---

### DELETE /api/alarms/recipients/{recipient_id}
Remove alarm notification recipient.

---

## Dashboard Endpoints

### GET /api/dashboard/activity
Get recent activity for dashboard.

**Response:**
```json
{
  "recent_readings": [...],
  "recent_alarms": [...],
  "online_devices": 5,
  "offline_devices": 1
}
```

---

### GET /api/dashboard/signal-strength
Get device signal strength data.

---

### GET /api/dashboard/volume-trend
Get volume trend data for charts.

**Query Params:**
- `gateway_id` (required)
- `channel` (optional): AI1, AI2, AI3
- `period` (optional): "day", "week", "month"

---

## Gateway Status

### GET /api/gateways/
Get status of all gateways.

**Response:**
```json
[
  {
    "gateway_id": "9YA123F0TFZ69A7T",
    "last_seen": "2026-01-24T10:30:00Z",
    "message_count": 15420,
    "is_online": true
  }
]
```

---

## User Settings

### GET /api/settings
Get user settings (cross-device sync).

### POST /api/settings
Save user settings.

**Request:**
```json
{
  "theme": "dark",
  "notifications_enabled": true,
  "default_gateway": "9YA123F0TFZ69A7T"
}
```

---

## Storage Stats

### GET /api/storage/stats
Get storage statistics.

**Response:**
```json
{
  "total_messages": 150000,
  "total_readings": 450000,
  "oldest_message": "2025-01-01T00:00:00Z",
  "storage_size_mb": 256.5
}
```

---

## Admin Endpoints (requires is_admin=true)

### GET /api/admin/users
List all users.

### POST /api/admin/users/create
Create a new user.

**Request:**
```json
{
  "email": "newuser@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "entity_name": "Company",
  "contact": "+1234567890",
  "location": "City",
  "is_staff": false,
  "send_welcome_email": true
}
```

### GET /api/admin/users/{user_id}
Get user details.

### PATCH /api/admin/users/{user_id}
Update user.

### DELETE /api/admin/users/{user_id}
Deactivate user.

### POST /api/admin/users/{user_id}/reset-password
Reset user password.

### GET /api/admin/stats
Get admin dashboard statistics.

---

## WebSocket (Real-time Data)

**URL:** `wss://chirongo.com/ws/gateway/{gateway_id}/`

Connect to receive real-time updates for a specific gateway.

**Message Format (received):**
```json
{
  "type": "reading",
  "data": {
    "gateway_id": "9YA123F0TFZ69A7T",
    "ai1": 7.25,
    "ai2": 5.10,
    "ai3": null,
    "timestamp": "2026-01-24T10:30:00Z"
  }
}
```

**Alarm Event:**
```json
{
  "type": "alarm",
  "data": {
    "event_type": "LOW",
    "device_name": "Tank A",
    "channel": "AI1",
    "level_value": 0.8,
    "threshold": 1.0
  }
}
```

---

## Error Responses

All endpoints return errors in this format:

```json
{
  "error": "Error message here"
}
```

Or with field-specific errors:

```json
{
  "errors": {
    "email": "This field is required",
    "password": "Password must be at least 8 characters"
  }
}
```

**HTTP Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `500` - Server Error

---

## Mobile App Integration Tips

1. **Store the token securely** (Keychain on iOS, EncryptedSharedPreferences on Android)

2. **Handle token expiration** - If you get 401, redirect to login

3. **Use WebSocket for real-time updates** instead of polling

4. **Implement offline mode** - Cache readings locally when offline

5. **Push notifications** - Use the alarm events to trigger local/remote notifications

6. **Rate limiting** - API has rate limiting (10 requests/second), implement exponential backoff

---

## Example: Flutter/Dart HTTP Client

```dart
import 'package:http/http.dart' as http;
import 'dart:convert';

class ChirongoApi {
  static const baseUrl = 'https://chirongo.com/api';
  String? _token;

  Future<Map<String, dynamic>> login(String email, String password) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );
    
    if (response.statusCode == 200) {
      final data = jsonDecode(response.body);
      _token = data['token'];
      return data;
    }
    throw Exception('Login failed');
  }

  Future<List<dynamic>> getDevices() async {
    final response = await http.get(
      Uri.parse('$baseUrl/devices'),
      headers: {
        'Authorization': 'Token $_token',
        'Content-Type': 'application/json',
      },
    );
    
    if (response.statusCode == 200) {
      return jsonDecode(response.body);
    }
    throw Exception('Failed to load devices');
  }

  Future<Map<String, dynamic>> getLatestReadings(String gatewayId) async {
    final response = await http.get(
      Uri.parse('$baseUrl/readings/latest?gateway_id=$gatewayId'),
      headers: {'Authorization': 'Token $_token'},
    );
    
    if (response.statusCode == 200) {
      return jsonDecode(response.body);
    }
    throw Exception('Failed to load readings');
  }
}
```

---

## Example: React Native Fetch

```javascript
const API_BASE = 'https://chirongo.com/api';

class ChirongoApi {
  constructor() {
    this.token = null;
  }

  async login(email, password) {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    
    const data = await response.json();
    if (response.ok) {
      this.token = data.token;
      return data;
    }
    throw new Error(data.error || 'Login failed');
  }

  async getDevices() {
    const response = await fetch(`${API_BASE}/devices`, {
      headers: { 'Authorization': `Token ${this.token}` },
    });
    return response.json();
  }

  async getLatestReadings(gatewayId) {
    const response = await fetch(
      `${API_BASE}/readings/latest?gateway_id=${gatewayId}`,
      { headers: { 'Authorization': `Token ${this.token}` } }
    );
    return response.json();
  }
}

export default new ChirongoApi();
```
