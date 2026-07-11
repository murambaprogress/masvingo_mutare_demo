"""
Database models for HydroCloud.
Stores raw MQTT messages and parsed analogue readings.
"""

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.contrib.auth.models import User
import json
import secrets


class UserProfile(models.Model):
    """
    Extended user profile with registration details.
    Stores entity info, contact, location, etc.
    """
    PROJECT_CHOICES = [
        ('masvingo', 'Masvingo'),
        ('mutare', 'Mutare'),
    ]

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='profile'
    )
    entity_name = models.CharField(max_length=255, help_text="Name of entity/organization")
    contact = models.CharField(max_length=50, help_text="Contact phone number")
    location = models.CharField(max_length=255, help_text="Location/City")
    representative = models.CharField(max_length=255, help_text="Representative name")
    address = models.TextField(help_text="Full address")

    # Project assignment — determines which dashboard/data the user can access
    project = models.CharField(
        max_length=20,
        choices=PROJECT_CHOICES,
        default='masvingo',
        db_index=True,
        help_text="Project assignment: masvingo (radar) or mutare (LoRa flow meters)"
    )
    
    # Email verification
    is_email_verified = models.BooleanField(default=False)
    verification_code = models.CharField(max_length=6, blank=True, null=True)
    verification_code_expires = models.DateTimeField(blank=True, null=True)
    
    # Admin creates users: forced password change on first login
    must_change_password = models.BooleanField(default=False, help_text="User must change password on next login")
    
    # Admin-only MFA (TOTP)
    admin_totp_secret = models.CharField(max_length=64, blank=True, null=True, help_text="Base32 TOTP secret for admin 2FA")
    admin_totp_enabled = models.BooleanField(default=False, help_text="Whether admin 2FA is enabled")
    admin_recovery_codes = models.JSONField(default=list, blank=True, help_text="Hashed recovery codes for admin 2FA")

    # Viewer role: read-only access, max 10 concurrent device sessions
    is_viewer = models.BooleanField(default=False, help_text="Viewer account: read-only access, max 10 concurrent devices")
    is_billing_only = models.BooleanField(default=False, help_text="Restrict this account to billing document management")
    viewer_source_email = models.EmailField(blank=True, default='', help_text="For viewer accounts: email of the account whose settings this viewer inherits.")

    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'user_profiles'
        verbose_name = 'User Profile'
        verbose_name_plural = 'User Profiles'
    
    def __str__(self):
        return f"{self.entity_name} ({self.user.email})"
    
    def generate_verification_code(self):
        """Generate a 6-digit verification code."""
        self.verification_code = ''.join([str(secrets.randbelow(10)) for _ in range(6)])
        self.verification_code_expires = timezone.now() + timezone.timedelta(hours=24)
        self.save(update_fields=['verification_code', 'verification_code_expires'])
        return self.verification_code
    
    def verify_code(self, code):
        """Verify the code and mark email as verified."""
        if not self.verification_code or not self.verification_code_expires:
            return False, "No verification code found"
        
        if timezone.now() > self.verification_code_expires:
            return False, "Verification code has expired"
        
        if self.verification_code != code:
            return False, "Invalid verification code"
        
        self.is_email_verified = True
        self.verification_code = None
        self.verification_code_expires = None
        self.save(update_fields=['is_email_verified', 'verification_code', 'verification_code_expires'])
        return True, "Email verified successfully"


class Device(models.Model):
    """User-managed device mapping (for Device Management UI)."""

    gateway_id = models.CharField(max_length=50, db_index=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, default='')
    location = models.CharField(max_length=255, blank=True, default='')
    is_active = models.BooleanField(default=True)
    
    # Tank settings per sensor (AI1, AI2, AI3)
    ai1_tank_height = models.FloatField(default=10.0, help_text="AI1 tank height in meters")
    ai2_tank_height = models.FloatField(default=10.0, help_text="AI2 tank height in meters")
    ai3_tank_height = models.FloatField(default=10.0, help_text="AI3 tank height in meters")
    
    ai1_tank_radius = models.FloatField(default=1.0, help_text="AI1 tank radius in meters")
    ai2_tank_radius = models.FloatField(default=1.0, help_text="AI2 tank radius in meters")
    ai3_tank_radius = models.FloatField(default=1.0, help_text="AI3 tank radius in meters")

    # Alarm thresholds per sensor (AI1, AI2, AI3) in meters.
    # Nullable so alarms can be effectively disabled per channel.
    ai1_invert_level_alarm = models.FloatField(null=True, blank=True, help_text="AI1 low level alarm threshold in meters")
    ai2_invert_level_alarm = models.FloatField(null=True, blank=True, help_text="AI2 low level alarm threshold in meters")
    ai3_invert_level_alarm = models.FloatField(null=True, blank=True, help_text="AI3 low level alarm threshold in meters")

    ai1_full_supply_alarm = models.FloatField(null=True, blank=True, help_text="AI1 high level alarm threshold in meters")
    ai2_full_supply_alarm = models.FloatField(null=True, blank=True, help_text="AI2 high level alarm threshold in meters")
    ai3_full_supply_alarm = models.FloatField(null=True, blank=True, help_text="AI3 high level alarm threshold in meters")

    # Alarm reminder interval per sensor (seconds). If null, falls back to ALARM_REMINDER_INTERVAL_SECONDS.
    ai1_alarm_reminder_interval_seconds = models.IntegerField(null=True, blank=True, help_text="AI1 alarm reminder interval in seconds")
    ai2_alarm_reminder_interval_seconds = models.IntegerField(null=True, blank=True, help_text="AI2 alarm reminder interval in seconds")
    ai3_alarm_reminder_interval_seconds = models.IntegerField(null=True, blank=True, help_text="AI3 alarm reminder interval in seconds")
    
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'devices'
        indexes = [
            models.Index(fields=['gateway_id', 'name']),
        ]

    def __str__(self):
        return f"{self.name} ({self.gateway_id})"


class GatewayMessage(models.Model):
    """
    Raw MQTT message storage for historical auditing.
    Stores everything as-is from MQTT.
    """
    gateway_id = models.CharField(max_length=50, db_index=True, help_text="Gateway topic/device ID")
    topic = models.CharField(max_length=255, help_text="Full MQTT topic")
    payload_raw = models.TextField(help_text="Raw JSON payload as received")
    device_time = models.CharField(max_length=50, blank=True, null=True, help_text="Timestamp from device payload")
    received_at = models.DateTimeField(default=timezone.now, db_index=True, help_text="Server receive timestamp")
    
    class Meta:
        db_table = 'gateway_messages_django'
        ordering = ['-received_at']
        indexes = [
            models.Index(fields=['gateway_id', '-received_at']),
        ]
    
    def __str__(self):
        return f"{self.gateway_id} @ {self.received_at}"
    
    def get_payload_dict(self):
        """Parse and return payload as dict."""
        try:
            return json.loads(self.payload_raw)
        except (json.JSONDecodeError, TypeError):
            return {}


class AiReading(models.Model):
    """Denormalized AI1–AI3 reading per message (drives UI/business logic)."""

    message = models.OneToOneField(
        GatewayMessage,
        on_delete=models.CASCADE,
        related_name='ai_reading',
    )
    gateway_id = models.CharField(max_length=50, db_index=True)
    device = models.ForeignKey(Device, on_delete=models.SET_NULL, null=True, blank=True)
    received_at = models.DateTimeField(default=timezone.now, db_index=True)

    ai1 = models.FloatField(null=True, blank=True)
    ai2 = models.FloatField(null=True, blank=True)
    ai3 = models.FloatField(null=True, blank=True)

    parse_ok = models.BooleanField(default=True)
    parse_error = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        db_table = 'ai_readings'
        ordering = ['-received_at']
        indexes = [
            models.Index(fields=['gateway_id', '-received_at']),
            models.Index(fields=['device', '-received_at']),
        ]

    def __str__(self):
        return f"{self.gateway_id} AI1-3 @ {self.received_at}"


class AlarmConfig(models.Model):
    """Per-device alarm thresholds configured by the frontend."""

    AI_CHOICES = [
        ('AI1', 'AI1'),
        ('AI2', 'AI2'),
        ('AI3', 'AI3'),
    ]

    device = models.OneToOneField(Device, on_delete=models.CASCADE, related_name='alarm_config')
    enabled = models.BooleanField(default=True)

    ai_source = models.CharField(max_length=3, choices=AI_CHOICES, default='AI1')
    invert_level = models.FloatField(null=True, blank=True)
    full_supply = models.FloatField(null=True, blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'alarm_configs'

    def __str__(self):
        return f"AlarmConfig({self.device_id})"


class AlarmEvent(models.Model):
    TYPE_INVERT = 'invert_level'
    TYPE_FULL = 'full_supply'
    TYPE_GATEWAY_OFFLINE = 'gateway_offline'
    TYPE_CHOICES = [
        (TYPE_INVERT, 'Invert level'),
        (TYPE_FULL, 'Full supply'),
        (TYPE_GATEWAY_OFFLINE, 'Gateway offline'),
    ]

    device = models.ForeignKey(Device, on_delete=models.CASCADE, related_name='alarm_events')
    gateway_id = models.CharField(max_length=50, db_index=True)
    event_type = models.CharField(max_length=32, choices=TYPE_CHOICES)
    triggered_at = models.DateTimeField(default=timezone.now, db_index=True)
    current_value = models.FloatField()
    ai_source = models.CharField(max_length=3, default='AI1')

    acknowledged = models.BooleanField(default=False)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    last_email_sent_at = models.DateTimeField(null=True, blank=True)
    acknowledged_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='acknowledged_alarm_events',
    )

    class Meta:
        db_table = 'alarm_events'
        ordering = ['-triggered_at']
        indexes = [
            models.Index(fields=['acknowledged', '-triggered_at'], name='alarm_events_ack_trig_idx'),
            models.Index(fields=['device', '-triggered_at']),
            models.Index(fields=['gateway_id', '-triggered_at']),
            models.Index(fields=['event_type', '-triggered_at']),
        ]

    def __str__(self):
        return f"{self.device_id} {self.event_type} @ {self.triggered_at}"


class AlarmNotificationRecipient(models.Model):
    """Email recipient to notify when alarms trigger for a given device."""

    device = models.ForeignKey(Device, on_delete=models.CASCADE, related_name='alarm_recipients')
    email = models.EmailField(max_length=254)
    name = models.CharField(max_length=120, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'alarm_notification_recipients'
        indexes = [
            models.Index(fields=['device', 'email']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['device', 'email'], name='uniq_alarm_recipient_device_email'),
        ]

    def __str__(self):
        return f"{self.email} ({self.device_id})"


class AnalogueReading(models.Model):
    """
    Parsed analogue input readings for easy querying.
    One record per channel per message.
    """
    message = models.ForeignKey(
        GatewayMessage, 
        on_delete=models.CASCADE, 
        related_name='analogue_readings'
    )
    gateway_id = models.CharField(max_length=50, db_index=True)
    channel = models.CharField(max_length=10, db_index=True, help_text="Channel name: I1, I2, ... I8")
    raw_value = models.FloatField(help_text="Raw mA value from sensor")
    level_meters = models.FloatField(help_text="Converted water level in meters (0-10m)")
    received_at = models.DateTimeField(default=timezone.now, db_index=True)
    
    class Meta:
        db_table = 'analogue_readings'
        ordering = ['-received_at']
        indexes = [
            models.Index(fields=['gateway_id', 'channel', '-received_at']),
            models.Index(fields=['channel', '-received_at']),
        ]
    
    def __str__(self):
        return f"{self.gateway_id}/{self.channel}: {self.level_meters}m @ {self.received_at}"
    
    @staticmethod
    def convert_ma_to_level(ma_value: float, tank_height=10.0) -> float:
        """
        Convert 4-20mA signal to water level for Holykell HR2000 Radar Sensor.
        
        Distance mode formula:
        - Distance (D) = ((mA - 4) / 16) × Tank Height
        - At 4mA: D = 0m (water at sensor level = full tank)
        - At 20mA: D = Tank Height (water at bottom = empty tank)
        
        Water Level = Tank Height - Distance
        """
        # Clamp mA value to valid range
        ma_value = max(4.0, min(20.0, ma_value))
        
        # Calculate distance from sensor to water surface
        distance = ((ma_value - 4.0) / 16.0) * tank_height
        
        # Calculate water level (height from bottom)
        water_level = tank_height - distance
        
        # Ensure non-negative
        return max(0.0, round(water_level, 2))


class GatewayStatus(models.Model):
    """
    Track gateway connection status and last seen time.
    """
    gateway_id = models.CharField(max_length=50, primary_key=True)
    name = models.CharField(max_length=120, blank=True, default='')
    last_seen = models.DateTimeField(default=timezone.now)
    message_count = models.PositiveIntegerField(default=0)
    is_online = models.BooleanField(default=True)

    # GPS location
    latitude = models.FloatField(default=0.0, help_text="GPS latitude")
    longitude = models.FloatField(default=0.0, help_text="GPS longitude")
    location = models.CharField(max_length=255, blank=True, default='', help_text="Site name or address")

    # Offline alert tracking
    offline_since = models.DateTimeField(null=True, blank=True)
    offline_first_alert_sent_at = models.DateTimeField(null=True, blank=True)
    offline_last_hourly_alert_sent_at = models.DateTimeField(null=True, blank=True)
    
    class Meta:
        db_table = 'gateway_status'
    
    def __str__(self):
        status = "online" if self.is_online else "offline"
        return f"{self.gateway_id}: {status}"


class CalibratedReading(models.Model):
    """
    Stores calibrated water level and volume readings.
    Uses per-sensor tank height and radius for accurate calculations.
    """
    gateway_id = models.CharField(max_length=50, db_index=True, help_text="Gateway device ID")
    channel = models.CharField(max_length=10, db_index=True, help_text="Sensor channel: I1, I2, I3, etc")
    sensor_name = models.CharField(max_length=120, blank=True, help_text="Custom sensor/tank name")
    
    # Calibrated measurements
    level_meters = models.FloatField(help_text="Calibrated water level in meters")
    volume_liters = models.FloatField(help_text="Calculated water volume in liters")
    
    # Tank parameters used for calculation
    tank_height = models.FloatField(help_text="Tank height in meters")
    tank_radius = models.FloatField(help_text="Tank radius in meters")
    
    # Raw data reference
    raw_value = models.FloatField(help_text="Original mA reading")
    
    # Timestamp
    timestamp = models.DateTimeField(default=timezone.now, db_index=True, help_text="Reading timestamp")
    
    # Optional device reference
    device = models.ForeignKey(Device, on_delete=models.SET_NULL, null=True, blank=True, related_name='calibrated_readings')
    
    class Meta:
        db_table = 'calibrated_readings'
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['gateway_id', 'channel', '-timestamp']),
            models.Index(fields=['sensor_name', '-timestamp']),
            models.Index(fields=['device', '-timestamp']),
        ]
    
    def __str__(self):
        return f"{self.sensor_name or self.gateway_id}/{self.channel}: {self.level_meters}m, {self.volume_liters}L @ {self.timestamp}"
    
    @staticmethod
    def calculate_volume(level_meters: float, radius_meters: float) -> float:
        """
        Calculate water volume in liters for a cylindrical tank.
        Volume = π × r² × h
        Returns volume in liters (1 m³ = 1000 liters)
        """
        import math
        volume_m3 = math.pi * (radius_meters ** 2) * level_meters
        volume_liters = volume_m3 * 1000
        return round(volume_liters, 2)


class UserSettings(models.Model):
    """
    Store user-specific settings for cross-device sync.
    Includes gateway names, sensor names, and calibration settings.
    """
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name='hydrocloud_settings'
    )
    # Store all settings as JSON for flexibility
    gateway_names = models.JSONField(default=dict, blank=True, help_text="Custom gateway display names")
    sensor_names = models.JSONField(default=dict, blank=True, help_text="Custom sensor/tank display names")
    sensor_settings = models.JSONField(default=dict, blank=True, help_text="Tank calibration settings (height, radius, alarms)")
    alarm_recipients = models.JSONField(default=dict, blank=True, help_text="Alarm email recipients per gateway")
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'user_settings'
        verbose_name = 'User Settings'
        verbose_name_plural = 'User Settings'
    
    def __str__(self):
        return f"Settings for {self.user}"


class UserDeviceSession(models.Model):
    """
    Per-device session token for viewer accounts.
    Max MAX_DEVICES concurrent sessions; oldest is evicted when limit is exceeded.
    """
    MAX_DEVICES = 10

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='device_sessions',
    )
    token = models.CharField(max_length=64, unique=True, db_index=True, help_text="Per-device session token (hex)")
    device_info = models.CharField(max_length=500, blank=True, help_text="User-Agent / device description")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    last_active = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'user_device_sessions'
        ordering = ['last_active']

    def __str__(self):
        return f"Session({self.user_id}) {self.token[:8]}… @ {self.last_active}"

    @classmethod
    def create_session(cls, user, device_info='', ip_address=None):
        """
        Create a new device session for *user*.
        If the user already has MAX_DEVICES active sessions the least-recently-active
        one is deleted first (booted) so the total stays at MAX_DEVICES.
        Returns the new UserDeviceSession instance.
        """
        sessions = cls.objects.filter(user=user).order_by('last_active')
        count = sessions.count()
        if count >= cls.MAX_DEVICES:
            # Boot enough sessions to make room for exactly one new one
            to_delete = list(sessions[: count - cls.MAX_DEVICES + 1])
            cls.objects.filter(pk__in=[s.pk for s in to_delete]).delete()

        token_key = secrets.token_hex(32)
        return cls.objects.create(
            user=user,
            token=token_key,
            device_info=device_info,
            ip_address=ip_address,
        )


class BillingDocument(models.Model):
    DOCUMENT_TYPES = [('invoice', 'Invoice'), ('quotation', 'Quotation')]
    STATUS_CHOICES = [
        ('draft', 'Draft'), ('sent', 'Sent'), ('viewed', 'Viewed'),
        ('accepted', 'Accepted'), ('declined', 'Declined'), ('invoiced', 'Invoiced'),
        ('paid', 'Paid'), ('overdue', 'Overdue'),
        ('cancelled', 'Cancelled'),
    ]

    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='billing_documents')
    document_type = models.CharField(max_length=12, choices=DOCUMENT_TYPES)
    number = models.CharField(max_length=40)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default='draft')
    client_name = models.CharField(max_length=255)
    client_email = models.EmailField(blank=True)
    client_address = models.TextField(blank=True)
    issue_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=8, default='USD')
    items = models.JSONField(default=list)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    notes = models.TextField(blank=True)
    company_details = models.JSONField(default=dict)
    share_token = models.CharField(max_length=64, unique=True, default=secrets.token_urlsafe)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'billing_documents'
        constraints = [
            models.UniqueConstraint(fields=['owner', 'number'], name='unique_billing_number_per_owner'),
        ]
        ordering = ['-created_at']


class BillingStatusEvent(models.Model):
    document = models.ForeignKey(BillingDocument, on_delete=models.CASCADE, related_name='status_events')
    status = models.CharField(max_length=12, choices=BillingDocument.STATUS_CHOICES)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'billing_status_events'
        ordering = ['-created_at']


class BillingSequence(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='billing_sequences')
    document_type = models.CharField(max_length=12, choices=BillingDocument.DOCUMENT_TYPES)
    company_key = models.CharField(max_length=40, default='hydrogeospatial')
    year = models.PositiveIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'billing_sequences'
        constraints = [
            models.UniqueConstraint(
                fields=['owner', 'company_key', 'document_type', 'year'], name='unique_billing_sequence'
            ),
        ]


# =============================================================================
# LoRaWAN models have been moved to the mutare app.
# Import them here for backward compatibility with existing code.
# =============================================================================
from mutare.models import LoRaWANGateway, LoRaWANDevice, FlowMeterReading, LoRaWANMessage  # noqa: F401
