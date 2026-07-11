"""
Tests for the API app.
"""

from datetime import datetime, timedelta
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from .models import GatewayMessage, AnalogueReading, GatewayStatus, CalibratedReading


class AnalogueReadingModelTests(TestCase):
    """Tests for AnalogueReading model."""
    
    def test_convert_4ma_to_0m(self):
        """4mA should convert to 10m (tank full in distance mode)."""
        level = AnalogueReading.convert_ma_to_level(4.0)
        self.assertEqual(level, 10.0)
    
    def test_convert_20ma_to_10m(self):
        """20mA should convert to 0m (tank empty in distance mode)."""
        level = AnalogueReading.convert_ma_to_level(20.0)
        self.assertEqual(level, 0.0)
    
    def test_convert_12ma_to_5m(self):
        """12mA should convert to 5m (tank half)."""
        level = AnalogueReading.convert_ma_to_level(12.0)
        self.assertEqual(level, 5.0)
    
    def test_convert_below_4ma_clamped(self):
        """Values below 4mA should return 10m."""
        level = AnalogueReading.convert_ma_to_level(3.0)
        self.assertEqual(level, 10.0)


class GatewayMessageModelTests(TestCase):
    """Tests for GatewayMessage model."""
    
    def test_create_message(self):
        """Test creating a gateway message."""
        msg = GatewayMessage.objects.create(
            gateway_id='TEST123',
            topic='TEST123/sensor',
            payload_raw='{"test": true}',
            device_time='2025-01-14 12:00:00',
        )
        self.assertEqual(msg.gateway_id, 'TEST123')
        self.assertIsNotNone(msg.received_at)
    
    def test_message_ordering(self):
        """Messages should be ordered by received_at descending."""
        msg1 = GatewayMessage.objects.create(
            gateway_id='TEST123',
            topic='TEST123',
            payload_raw='{"seq": 1}',
        )
        msg2 = GatewayMessage.objects.create(
            gateway_id='TEST123',
            topic='TEST123',
            payload_raw='{"seq": 2}',
        )
        
        messages = GatewayMessage.objects.all()
        self.assertEqual(messages[0].payload_raw, '{"seq": 2}')


class APIEndpointTests(TestCase):
    """Tests for API endpoints."""
    
    def setUp(self):
        self.client = APIClient()
        from django.contrib.auth.models import User
        self.user = User.objects.create_user(username='testuser', password='password')
        self.client.force_authenticate(user=self.user)
        
        # Create test data
        self.message = GatewayMessage.objects.create(
            gateway_id='9YA123F0TFZ69A7T',
            topic='9YA123F0TFZ69A7T/sensor',
            payload_raw='{"sensorDatas": [{"flag": "I1", "value": 7.34}]}',
        )
        
        self.reading = AnalogueReading.objects.create(
            message=self.message,
            gateway_id='9YA123F0TFZ69A7T',
            channel='I1',
            raw_value=7.34,
            level_meters=2.09,
        )
        
        self.status = GatewayStatus.objects.create(
            gateway_id='9YA123F0TFZ69A7T',
            is_online=True,
            message_count=10,
        )

        self.calibrated = CalibratedReading.objects.create(
            gateway_id='9YA123F0TFZ69A7T',
            channel='I1',
            sensor_name='Test Tank',
            level_meters=2.09,
            volume_liters=1045.0,
            tank_height=10.0,
            tank_radius=2.5,
            raw_value=7.34,
            timestamp=timezone.now(),
        )
    
    def test_latest_readings_endpoint(self):
        """Test /api/latest/ endpoint."""
        response = self.client.get(reverse('api:latest'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        # Response is paginated
        self.assertIn('results', data)
        self.assertGreater(len(data['results']), 0)
    
    def test_latest_readings_by_gateway(self):
        """Test /api/latest/?gateway=xxx endpoint."""
        response = self.client.get(reverse('api:latest'), {'gateway': '9YA123F0TFZ69A7T'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
    
    def test_history_endpoint(self):
        """Test /api/history/ endpoint."""
        response = self.client.get(reverse('api:history'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('results', response.json())
    
    def test_history_with_filters(self):
        """Test /api/history/ with filters."""
        response = self.client.get(reverse('api:history'), {
            'gateway': '9YA123F0TFZ69A7T',
            'channel': 'I1',
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
    
    def test_gateways_endpoint(self):
        """Test /api/gateways/ endpoint."""
        response = self.client.get(reverse('api:gateways'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsInstance(response.json(), list)
    
    def test_messages_endpoint(self):
        """Test /api/messages/ endpoint."""
        response = self.client.get(reverse('api:messages'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
    
    def test_health_endpoint(self):
        """Test /health/ endpoint."""
        response = self.client.get('/health/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['status'], 'healthy')
        self.assertIn('hydrocloud', data['service'])

    def test_calibrated_readings_endpoint(self):
        """Test /api/readings/calibrated endpoint."""
        response = self.client.get(reverse('api:calibrated_readings'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # It is paginated by default
        self.assertIn('results', response.json())

    def test_calibrated_readings_downsampling(self):
        """Test /api/readings/calibrated?downsample=daily endpoint."""
        response = self.client.get(reverse('api:calibrated_readings'), {'downsample': 'daily'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Bypasses pagination, so it's a list
        self.assertIsInstance(response.json(), list)
        self.assertGreater(len(response.json()), 0)


class GatewayStatusTests(TestCase):
    """Tests for GatewayStatus model."""
    
    def test_create_status(self):
        """Test creating gateway status."""
        status = GatewayStatus.objects.create(
            gateway_id='TEST123',
            is_online=True,
            message_count=5,
        )
        self.assertEqual(status.gateway_id, 'TEST123')
        self.assertTrue(status.is_online)
    
    def test_update_or_create(self):
        """Test update_or_create functionality."""
        GatewayStatus.objects.update_or_create(
            gateway_id='TEST123',
            defaults={'is_online': True, 'message_count': 1}
        )
        
        GatewayStatus.objects.update_or_create(
            gateway_id='TEST123',
            defaults={'is_online': True, 'message_count': 2}
        )
        
        # Should only have one record
        self.assertEqual(GatewayStatus.objects.filter(gateway_id='TEST123').count(), 1)
        
        # Count should be updated
        status = GatewayStatus.objects.get(gateway_id='TEST123')
        self.assertEqual(status.message_count, 2)
