"""
Management command to clear all historical sensor/reading data.
Preserves all system configuration: devices, alarm configs,
notification recipients, user profiles, and user settings.

Usage:
    python manage.py flush_sensor_data
    python manage.py flush_sensor_data --confirm   # skip interactive prompt
"""

from django.core.management.base import BaseCommand
from django.db import connection, transaction
from django.utils import timezone

from api.models import (
    GatewayMessage,
    AnalogueReading,
    AiReading,
    CalibratedReading,
    AlarmEvent,
    GatewayStatus,
)


class Command(BaseCommand):
    help = "Delete all historical sensor data. Configuration (devices, alarms, users) is kept intact."

    def add_arguments(self, parser):
        parser.add_argument(
            "--confirm",
            action="store_true",
            help="Skip the interactive confirmation prompt.",
        )

    def handle(self, *args, **options):
        if not options["confirm"]:
            self.stdout.write(self.style.WARNING(
                "\nThis will permanently delete ALL sensor readings, gateway messages, "
                "calibrated data, and alarm events.\n"
                "Device configuration, alarm settings, users, and notification recipients "
                "will NOT be affected.\n"
            ))
            answer = input("Type 'yes' to continue: ").strip().lower()
            if answer != "yes":
                self.stdout.write("Aborted.")
                return

        self.stdout.write("Flushing sensor data...")

        with transaction.atomic():
            # Count before deletion for the summary
            msg_count = GatewayMessage.objects.count()
            analogue_count = AnalogueReading.objects.count()
            ai_count = AiReading.objects.count()
            calibrated_count = CalibratedReading.objects.count()
            alarm_event_count = AlarmEvent.objects.count()
            gateway_status_count = GatewayStatus.objects.count()

            # Delete alarm events (no cascade dependencies)
            AlarmEvent.objects.all().delete()
            self.stdout.write(f"  Deleted {alarm_event_count} alarm events")

            # Delete calibrated readings (FK to Device is SET_NULL — safe to delete directly)
            CalibratedReading.objects.all().delete()
            self.stdout.write(f"  Deleted {calibrated_count} calibrated readings")

            # Delete gateway messages — cascades to AnalogueReading and AiReading
            GatewayMessage.objects.all().delete()
            self.stdout.write(
                f"  Deleted {msg_count} gateway messages "
                f"(+ {analogue_count} analogue readings, {ai_count} AI readings via cascade)"
            )

            # Reset gateway_status counters but keep location/name config
            GatewayStatus.objects.all().update(
                message_count=0,
                is_online=False,
                last_seen=timezone.now(),
                offline_since=None,
                offline_first_alert_sent_at=None,
                offline_last_hourly_alert_sent_at=None,
            )
            self.stdout.write(f"  Reset counters on {gateway_status_count} gateway status entries")

            # Reset auto-increment counters so IDs start from 1 again (MySQL)
            with connection.cursor() as cursor:
                for table in (
                    "gateway_messages_django",
                    "analogue_readings",
                    "ai_readings",
                    "calibrated_readings",
                    "alarm_events",
                ):
                    try:
                        cursor.execute(f"ALTER TABLE `{table}` AUTO_INCREMENT = 1;")
                    except Exception:
                        pass  # Not critical — silently skip if DB doesn't support it

        self.stdout.write(self.style.SUCCESS(
            "\nDone. All sensor data cleared. System configuration is intact.\n"
            "The system is ready to capture real data from scratch."
        ))
