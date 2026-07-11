"""
Management command to recalculate water levels for existing AnalogueReading records
using the correct tank heights from Device model.

Usage:
    python manage.py recalculate_levels
    python manage.py recalculate_levels --dry-run
"""

from django.core.management.base import BaseCommand
from api.models import Device, AnalogueReading


class Command(BaseCommand):
    help = 'Recalculate water levels for existing readings using correct tank heights from Device model'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be updated without making changes',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        
        if dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN - No changes will be made'))
        
        # Get all devices with their tank heights
        devices = {d.gateway_id: d for d in Device.objects.all()}
        
        self.stdout.write(f'Found {len(devices)} devices:')
        for gateway_id, device in devices.items():
            self.stdout.write(f'  {gateway_id}: AI1={device.ai1_tank_height}m, AI2={device.ai2_tank_height}m, AI3={device.ai3_tank_height}m')
        
        # Get all readings
        readings = AnalogueReading.objects.all()
        total_count = readings.count()
        updated_count = 0
        
        self.stdout.write(f'\nProcessing {total_count} readings...')
        
        # Process in batches
        batch_size = 1000
        to_update = []
        
        for reading in readings.iterator(chunk_size=batch_size):
            # Get device for this gateway
            device = devices.get(reading.gateway_id)
            if not device:
                continue
            
            # Get tank height for this channel
            # Channel is stored as a string like 'I1', 'I2', 'I3'
            tank_height = 10.0  # default
            if reading.channel in ['I1', '1', 1]:
                tank_height = device.ai1_tank_height
            elif reading.channel in ['I2', '2', 2]:
                tank_height = device.ai2_tank_height
            elif reading.channel in ['I3', '3', 3]:
                tank_height = device.ai3_tank_height
            
            # Recalculate level
            raw_value = reading.raw_value
            distance = ((raw_value - 4) / 16) * tank_height
            new_level = tank_height - distance
            
            # Check if level changed
            if abs(reading.level_meters - new_level) > 0.001:  # tolerance for float comparison
                old_level = reading.level_meters
                reading.level_meters = new_level
                to_update.append(reading)
                updated_count += 1
                
                if updated_count <= 10:  # Show first 10 changes as examples
                    self.stdout.write(
                        f'  {reading.gateway_id} AI{reading.channel}: '
                        f'{raw_value}mA with {tank_height}m tank: '
                        f'{old_level:.3f}m -> {new_level:.3f}m'
                    )
            
            # Bulk update every batch_size records
            if len(to_update) >= batch_size:
                if not dry_run:
                    AnalogueReading.objects.bulk_update(to_update, ['level_meters'])
                to_update = []
        
        # Update remaining records
        if to_update and not dry_run:
            AnalogueReading.objects.bulk_update(to_update, ['level_meters'])
        
        # Summary
        self.stdout.write('\n' + '='*60)
        self.stdout.write(self.style.SUCCESS(
            f'{"Would update" if dry_run else "Updated"} {updated_count} of {total_count} readings'
        ))
        if updated_count > 0:
            percentage = (updated_count / total_count) * 100
            self.stdout.write(f'Changed: {percentage:.1f}%')
        if dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN - No changes were made. Run without --dry-run to apply.'))
