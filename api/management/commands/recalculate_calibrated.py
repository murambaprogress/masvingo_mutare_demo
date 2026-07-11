from django.core.management.base import BaseCommand
from api.models import Device, CalibratedReading


class Command(BaseCommand):
    help = 'Recalculate all calibrated readings using current device tank settings'

    def add_arguments(self, parser):
        parser.add_argument(
            '--gateway',
            type=str,
            help='Recalculate only for specific gateway ID',
        )
        parser.add_argument(
            '--channel',
            type=str,
            choices=['I1', 'I2', 'I3'],
            help='Recalculate only for specific channel',
        )

    def handle(self, *args, **options):
        gateway_filter = options.get('gateway')
        channel_filter = options.get('channel')
        
        # Get devices
        devices = Device.objects.all()
        if gateway_filter:
            devices = devices.filter(gateway_id=gateway_filter)
        
        total_updated = 0
        
        for device in devices:
            self.stdout.write(f'\nProcessing device: {device.gateway_id}')
            
            # Process each channel
            channels = {
                'I1': ('ai1_tank_height', 'ai1_tank_radius'),
                'I2': ('ai2_tank_height', 'ai2_tank_radius'),
                'I3': ('ai3_tank_height', 'ai3_tank_radius'),
            }
            
            for channel, (height_field, radius_field) in channels.items():
                if channel_filter and channel != channel_filter:
                    continue
                
                tank_height = getattr(device, height_field, 10.0)
                tank_radius = getattr(device, radius_field, 1.0)
                
                # Get readings for this channel
                readings = CalibratedReading.objects.filter(
                    gateway_id=device.gateway_id,
                    channel=channel
                )
                
                count = readings.count()
                if count == 0:
                    continue
                
                self.stdout.write(f'  {channel}: Recalculating {count} readings with height={tank_height}m, radius={tank_radius}m')
                
                # Bulk update
                updated = 0
                for reading in readings:
                    # Recalculate level
                    distance = ((reading.raw_value - 4) / 16) * tank_height
                    new_level = max(0, tank_height - distance)
                    
                    # Recalculate volume
                    new_volume = 3.14159 * (tank_radius ** 2) * new_level * 1000
                    
                    # Update
                    reading.level_meters = round(new_level, 2)
                    reading.volume_liters = round(new_volume, 2)
                    reading.tank_height = tank_height
                    reading.tank_radius = tank_radius
                    reading.save()
                    updated += 1
                
                self.stdout.write(self.style.SUCCESS(f'    ✓ Updated {updated} readings'))
                total_updated += updated
        
        self.stdout.write(self.style.SUCCESS(f'\n✓ Total: Recalculated {total_updated} readings'))
