"""
Mutare LoRaWAN Flow Meter Models.

Completely separate from the Masvingo radar models.
These models live in the `hydrocloud_mutare` database.
"""

from django.db import models
from django.utils import timezone


class LoRaWANGateway(models.Model):
    """LoRaWAN gateway/concentrator metadata (editable by users)."""
    gateway_id = models.CharField(max_length=100, primary_key=True, help_text="Gateway identifier")
    name = models.CharField(max_length=200, help_text="Editable display name")
    latitude = models.FloatField(default=0, help_text="GPS latitude")
    longitude = models.FloatField(default=0, help_text="GPS longitude")
    location = models.CharField(max_length=255, blank=True, default='', help_text="Human-readable location")
    flow_meter_count = models.PositiveIntegerField(default=7, help_text="Number of connected flow meters")
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'lorawan_gateways'
        verbose_name = 'LoRaWAN Gateway'

    def __str__(self):
        return f"{self.name} ({self.gateway_id})"

    @property
    def is_online(self):
        """Gateway is online if any of its flow meters were seen in last 2 minutes."""
        cutoff = timezone.now() - timezone.timedelta(minutes=2)
        return LoRaWANDevice.objects.filter(last_seen__gte=cutoff).exists()

    @property
    def last_seen(self):
        """Latest last_seen across all connected flow meters."""
        from django.db.models import Max
        result = LoRaWANDevice.objects.aggregate(latest=Max('last_seen'))
        return result.get('latest')


class LoRaWANDevice(models.Model):
    """LoRaWAN device registry (TUF2000B flow meters via RHF3M485)."""
    dev_eui = models.CharField(max_length=16, primary_key=True, help_text="Device EUI (hex)")
    dev_addr = models.CharField(max_length=8, blank=True, default='', help_text="LoRaWAN DevAddr (hex)")
    name = models.CharField(max_length=100, help_text="Friendly name")
    sensor_type = models.CharField(max_length=50, default='TUF2000B', help_text="Sensor type")
    location = models.CharField(max_length=255, blank=True, help_text="Installation location")
    latitude = models.FloatField(default=-18.9707, help_text="GPS latitude")
    longitude = models.FloatField(default=32.6727, help_text="GPS longitude")
    last_seen = models.DateTimeField(null=True, blank=True, help_text="Last message received")
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'lorawan_devices'
        verbose_name = 'LoRaWAN Device'

    @property
    def is_online(self):
        """Device is online if seen in last 2 minutes."""
        if not self.last_seen:
            return False
        return (timezone.now() - self.last_seen).total_seconds() < 120

    def __str__(self):
        return f"{self.name} ({self.dev_eui})"


class FlowMeterReading(models.Model):
    """Parsed flow meter readings from TUF2000B."""
    device = models.ForeignKey(LoRaWANDevice, on_delete=models.CASCADE, related_name='readings')
    flow_rate = models.FloatField(default=0, help_text="Flow rate m³/h")
    velocity = models.FloatField(default=0, help_text="Flow velocity m/s")
    total_positive = models.FloatField(default=0, help_text="Total positive flow m³")
    total_negative = models.FloatField(default=0, help_text="Total negative flow m³")
    raw_data = models.TextField(blank=True, help_text="Raw hex payload")
    timestamp = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'flow_meter_readings'
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['device', '-timestamp']),
        ]

    def __str__(self):
        return f"{self.device.name}: {self.flow_rate} m³/h @ {self.timestamp}"


class FlowMeterAlarmConfig(models.Model):
    """Per-device alarm thresholds for flow meters."""
    device = models.OneToOneField(LoRaWANDevice, on_delete=models.CASCADE,
                                  related_name='alarm_config', primary_key=True)
    enabled = models.BooleanField(default=True, help_text="Whether alarms are active for this device")
    low_flow_threshold = models.FloatField(default=5.0, help_text="Low flow alarm threshold (L/h)")
    max_flow_rate = models.FloatField(default=100.0, help_text="Max flow rate (L/h)")
    reminder_interval_seconds = models.IntegerField(default=3600,
        help_text="How often to resend while alarm persists (seconds)")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'flow_meter_alarm_configs'
        verbose_name = 'Flow Meter Alarm Config'

    def __str__(self):
        return f"AlarmConfig({self.device_id})"


class FlowMeterAlarmEvent(models.Model):
    """Alarm events triggered by flow meter readings."""
    TYPE_LOW_FLOW = 'low_flow'
    TYPE_ZERO_FLOW = 'zero_flow'
    TYPE_HIGH_FLOW = 'high_flow'
    TYPE_DEVICE_OFFLINE = 'device_offline'
    TYPE_CHOICES = [
        (TYPE_LOW_FLOW, 'Low flow'),
        (TYPE_ZERO_FLOW, 'Zero flow'),
        (TYPE_HIGH_FLOW, 'High flow'),
        (TYPE_DEVICE_OFFLINE, 'Device offline'),
    ]

    device = models.ForeignKey(LoRaWANDevice, on_delete=models.CASCADE, related_name='alarm_events')
    event_type = models.CharField(max_length=32, choices=TYPE_CHOICES)
    triggered_at = models.DateTimeField(default=timezone.now, db_index=True)
    current_value = models.FloatField(help_text="Flow rate at time of alarm (m³/h)")
    threshold_value = models.FloatField(help_text="Threshold that was crossed")
    message = models.TextField(blank=True, default='')

    acknowledged = models.BooleanField(default=False)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    resolved = models.BooleanField(default=False, help_text="Auto-resolved when reading returns to normal")
    resolved_at = models.DateTimeField(null=True, blank=True)
    last_email_sent_at = models.DateTimeField(null=True, blank=True)
    emails_sent_count = models.IntegerField(default=0)

    class Meta:
        db_table = 'flow_meter_alarm_events'
        ordering = ['-triggered_at']
        indexes = [
            models.Index(fields=['device', '-triggered_at']),
            models.Index(fields=['event_type', '-triggered_at']),
            models.Index(fields=['resolved', '-triggered_at']),
        ]

    def __str__(self):
        return f"{self.device_id} {self.event_type} @ {self.triggered_at}"


class LoRaWANMessage(models.Model):
    """Raw LoRaWAN uplink messages for debugging."""
    dev_eui = models.CharField(max_length=16, db_index=True)
    f_port = models.IntegerField(null=True)
    f_cnt = models.IntegerField(null=True)
    payload_hex = models.TextField()
    rssi = models.IntegerField(null=True)
    snr = models.FloatField(null=True)
    timestamp = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'lorawan_messages'
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.dev_eui} fPort={self.f_port} @ {self.timestamp}"
