from django.core.management.base import BaseCommand
from django.utils import timezone
from api.models import Device, AnalogueReading, CalibratedReading
from datetime import timedelta


class Command(BaseCommand):
    help = 'Backfill calibrated readings from existing analogue readings'

    def add_arguments(self, parser):
        parser.add_argument(
            '--days',
            type=int,
            default=7,
            help='Number of days to backfill (default: 7)',
        )
        parser.add_argument(
            '--limit',
            type=int,
            default=1000,
            help='Maximum number of readings to process (default: 1000)',
        )

    def handle(self, *args, **options):
        days = options['days']
        limit = options['limit']
        
        since = timezone.now() - timedelta(days=days)
        
        self.stdout.write(f'Backfilling calibrated readings from the last {days} days...')
        
        # Get recent analogue readings
        readings = AnalogueReading.objects.filter(
            received_at__gte=since
        ).order_by('-received_at')[:limit]
        
        total = readings.count()
        self.stdout.write(f'Found {total} analogue readings to process')
        
        created_count = 0
        skipped_count = 0
        
        for reading in readings:
            try:
                # Get device
                device = Device.objects.filter(gateway_id=reading.gateway_id).first()
                if not device:
                    skipped_count += 1
                    continue
                
                # Determine channel and get tank settings
                channel_lower = reading.channel.lower().replace('i', 'ai')
                tank_height = 10.0  # default
                tank_radius = 1.0  # default
                sensor_name = reading.channel
                
                if channel_lower == 'ai1':
                    tank_height = device.ai1_tank_height or 10.0
                    tank_radius = device.ai1_tank_radius or 1.0
                    sensor_name = 'AI1'
                elif channel_lower == 'ai2':
                    tank_height = device.ai2_tank_height or 10.0
                    tank_radius = device.ai2_tank_radius or 1.0
                    sensor_name = 'AI2'
                elif channel_lower == 'ai3':
                    tank_height = device.ai3_tank_height or 10.0
                    tank_radius = device.ai3_tank_radius or 1.0
                    sensor_name = 'AI3'
                
                # Calculate level
                if reading.raw_value and reading.raw_value >= 4.0:
                    distance = ((reading.raw_value - 4.0) / 16.0) * tank_height
                    level_meters = max(0, tank_height - distance)
                    
                    # Calculate volume
                    volume_liters = CalibratedReading.calculate_volume(
                        level_meters, tank_radius
                    )
                    
                    # Check if already exists
                    exists = CalibratedReading.objects.filter(
                        gateway_id=reading.gateway_id,
                        channel=reading.channel,
                        timestamp=reading.received_at
                    ).exists()
                    
                    if not exists:
                        CalibratedReading.objects.create(
                            gateway_id=reading.gateway_id,
                            channel=reading.channel,
                            sensor_name=sensor_name,
                            level_meters=level_meters,
                            volume_liters=volume_liters,
                            tank_height=tank_height,
                            tank_radius=tank_radius,
                            raw_value=reading.raw_value,
                            timestamp=reading.received_at
                        )
                        created_count += 1
                    else:
                        skipped_count += 1
                        
            except Exception as e:
                self.stdout.write(self.style.ERROR(f'Error processing reading: {e}'))
                skipped_count += 1
        
        self.stdout.write(self.style.SUCCESS(
            f'\nBackfill complete!'
            f'\n- Created: {created_count}'
            f'\n- Skipped: {skipped_count}'
            f'\n- Total processed: {total}'
        ))
