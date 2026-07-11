"""
DRF Serializers for HydroCloud API.
"""

from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import (
    GatewayMessage,
    AnalogueReading,
    GatewayStatus,
    Device,
    AiReading,
    AlarmConfig,
    AlarmEvent,
    AlarmNotificationRecipient,
    CalibratedReading,
)


User = get_user_model()


class MeSerializer(serializers.ModelSerializer):
    # Add profile fields
    entity_name = serializers.CharField(source='profile.entity_name', required=False, allow_blank=True)
    contact = serializers.CharField(source='profile.contact', read_only=True, required=False)
    location = serializers.CharField(source='profile.location', read_only=True, required=False)
    representative = serializers.CharField(source='profile.representative', read_only=True, required=False)
    address = serializers.CharField(source='profile.address', read_only=True, required=False)
    project = serializers.CharField(source='profile.project', read_only=True, required=False)
    is_verified = serializers.BooleanField(source='profile.is_email_verified', read_only=True, required=False)
    is_admin = serializers.SerializerMethodField()
    is_viewer = serializers.BooleanField(source='profile.is_viewer', read_only=True, required=False)
    is_billing_only = serializers.BooleanField(source='profile.is_billing_only', read_only=True, required=False)

    def get_is_admin(self, obj):
        return obj.is_staff or obj.is_superuser

    def update(self, instance, validated_data):
        profile_data = validated_data.pop('profile', {})
        instance = super().update(instance, validated_data)
        if profile_data:
            profile = instance.profile
            for attr, value in profile_data.items():
                setattr(profile, attr, value)
            profile.save()
        return instance
    
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email',
                  'entity_name', 'contact', 'location', 'representative', 'address',
                  'project', 'is_verified', 'is_admin', 'is_viewer', 'is_billing_only']


class AnalogueReadingSerializer(serializers.ModelSerializer):
    """Serializer for analogue input readings."""
    
    class Meta:
        model = AnalogueReading
        fields = ['id', 'gateway_id', 'channel', 'raw_value', 'level_meters', 'received_at']


class GatewayMessageSerializer(serializers.ModelSerializer):
    """Serializer for raw gateway messages."""
    analogue_readings = AnalogueReadingSerializer(many=True, read_only=True)
    
    class Meta:
        model = GatewayMessage
        fields = ['id', 'gateway_id', 'topic', 'payload_raw', 'device_time', 'received_at', 'analogue_readings']


class GatewayStatusSerializer(serializers.ModelSerializer):
    """Serializer for gateway status."""

    # Compute is_online from last_seen so it always reflects real-time state.
    # The DB flag can lag by up to 120s (monitor_gateway_offline interval) when
    # a gateway goes silent without an explicit MQTT disconnect event.
    is_online = serializers.SerializerMethodField()

    class Meta:
        model = GatewayStatus
        fields = ['gateway_id', 'name', 'last_seen', 'message_count', 'is_online', 'latitude', 'longitude', 'location']

    def get_is_online(self, obj):
        from django.utils import timezone
        from datetime import timedelta
        if not obj.last_seen:
            return False
        return (timezone.now() - obj.last_seen) < timedelta(hours=1)


class DeviceSerializer(serializers.ModelSerializer):
    is_online = serializers.BooleanField(read_only=True)
    last_seen = serializers.DateTimeField(read_only=True)

    class Meta:
        model = Device
        fields = [
            'id',
            'name',
            'gateway_id',
            'description',
            'location',
            'is_active',

            # Tank calibration (used for level/volume conversion)
            'ai1_tank_height',
            'ai2_tank_height',
            'ai3_tank_height',
            'ai1_tank_radius',
            'ai2_tank_radius',
            'ai3_tank_radius',

            # Alarm thresholds stored on the device (preferred runtime source)
            'ai1_invert_level_alarm',
            'ai2_invert_level_alarm',
            'ai3_invert_level_alarm',
            'ai1_full_supply_alarm',
            'ai2_full_supply_alarm',
            'ai3_full_supply_alarm',

            'created_at',
            'updated_at',
            'is_online',
            'last_seen',
        ]


class AiReadingSerializer(serializers.ModelSerializer):
    class Meta:
        model = AiReading
        fields = [
            'id',
            'gateway_id',
            'device',
            'received_at',
            'ai1',
            'ai2',
            'ai3',
            'parse_ok',
            'parse_error',
        ]


class AlarmConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = AlarmConfig
        fields = ['device', 'enabled', 'ai_source', 'invert_level', 'full_supply', 'updated_at']
        read_only_fields = ['updated_at']


class AlarmEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = AlarmEvent
        fields = [
            'id',
            'device',
            'gateway_id',
            'event_type',
            'triggered_at',
            'current_value',
            'ai_source',
            'acknowledged',
            'acknowledged_at',
        ]


class AlarmNotificationRecipientSerializer(serializers.ModelSerializer):
    class Meta:
        model = AlarmNotificationRecipient
        fields = ['id', 'device', 'email', 'name', 'is_active', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']


class CalibratedReadingSerializer(serializers.ModelSerializer):
    """Serializer for calibrated readings with volume."""
    
    class Meta:
        model = CalibratedReading
        fields = [
            'id',
            'gateway_id',
            'channel',
            'sensor_name',
            'level_meters',
            'volume_liters',
            'tank_height',
            'tank_radius',
            'raw_value',
            'timestamp',
        ]


class LatestReadingSerializer(serializers.Serializer):
    """
    Simplified serializer for latest readings endpoint.
    Returns tank levels in a dashboard-friendly format.
    """
    gateway_id = serializers.CharField()
    timestamp = serializers.DateTimeField()
    tanks = serializers.DictField(child=serializers.FloatField())


class RealtimeMessageSerializer(serializers.Serializer):
    """
    Serializer for WebSocket realtime messages.
    Simple and consistent payload for React frontend.
    """
    event = serializers.CharField()  # 'reading', 'status', etc.
    gateway_id = serializers.CharField()
    timestamp = serializers.DateTimeField()
    data = serializers.DictField()
