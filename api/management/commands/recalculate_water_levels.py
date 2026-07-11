from django.core.management.base import BaseCommand
from api.models import AnalogueReading


class Command(BaseCommand):
    help = 'Recalculate water levels for all analogue readings using correct formula'

    def handle(self, *args, **options):
        self.stdout.write('Recalculating water levels for all readings...')
        
        readings = AnalogueReading.objects.all()
        total = readings.count()
        
        self.stdout.write(f'Found {total} readings to process')
        
        updated = 0
        for reading in readings.iterator(chunk_size=1000):
            old_level = reading.level_meters
            # Recalculate with correct formula
            new_level = AnalogueReading.convert_ma_to_level(reading.raw_value, tank_height=10.0)
            
            if abs(old_level - new_level) > 0.01:  # Only update if changed significantly
                reading.level_meters = new_level
                reading.save(update_fields=['level_meters'])
                updated += 1
                
                if updated % 100 == 0:
                    self.stdout.write(f'Updated {updated}/{total} readings...')
        
        self.stdout.write(self.style.SUCCESS(f'Successfully recalculated {updated} readings'))
