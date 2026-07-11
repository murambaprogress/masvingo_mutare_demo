from __future__ import annotations

from typing import Optional

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from api.models import AlarmNotificationRecipient, AiReading, Device
from api.services.alarms import evaluate_alarms_for_reading


class Command(BaseCommand):
    help = (
        "Configure per-sensor (AI1/AI2/AI3) alarm thresholds and email recipients for overflow/low-level alerts. "
        "Optionally evaluates the latest reading to trigger events/emails immediately."
    )

    def add_arguments(self, parser):
        parser.add_argument("--gateway-id", required=True, help="Gateway ID (e.g. 9YA123F0TFZ69A7T)")
        parser.add_argument("--device-name", default=None, help="Optional device name to set")

        parser.add_argument("--ai", choices=["AI1", "AI2", "AI3"], default="AI1", help="Sensor channel")
        parser.add_argument("--tank-height", type=float, default=None, help="Tank height (meters)")

        parser.add_argument("--full", type=float, default=None, help="Full/overflow threshold (meters)")
        parser.add_argument("--invert", type=float, default=None, help="Low/invert threshold (meters)")

        parser.add_argument("--email", action="append", default=[], help="Recipient email (repeatable)")
        parser.add_argument("--inactive", action="store_true", help="Add recipients as inactive")

        parser.add_argument(
            "--evaluate-latest",
            action="store_true",
            help="Evaluate the latest AiReading now (creates AlarmEvent + sends email if triggered)",
        )

    def _set_ai_fields(
        self,
        device: Device,
        *,
        ai: str,
        tank_height: Optional[float],
        full: Optional[float],
        invert: Optional[float],
    ) -> None:
        ai = ai.upper()
        updates: dict[str, object] = {}

        if ai == "AI1":
            if tank_height is not None:
                updates["ai1_tank_height"] = float(tank_height)
            if full is not None:
                updates["ai1_full_supply_alarm"] = float(full)
            if invert is not None:
                updates["ai1_invert_level_alarm"] = float(invert)
        elif ai == "AI2":
            if tank_height is not None:
                updates["ai2_tank_height"] = float(tank_height)
            if full is not None:
                updates["ai2_full_supply_alarm"] = float(full)
            if invert is not None:
                updates["ai2_invert_level_alarm"] = float(invert)
        elif ai == "AI3":
            if tank_height is not None:
                updates["ai3_tank_height"] = float(tank_height)
            if full is not None:
                updates["ai3_full_supply_alarm"] = float(full)
            if invert is not None:
                updates["ai3_invert_level_alarm"] = float(invert)
            
        if updates:
            for k, v in updates.items():
                setattr(device, k, v)
            device.save(update_fields=list(updates.keys()) + ["updated_at"])

    def handle(self, *args, **options):
        gateway_id: str = options["gateway_id"]
        ai: str = options["ai"]

        device, created = Device.objects.get_or_create(
            gateway_id=gateway_id,
            defaults={"name": options.get("device_name") or f"Device {gateway_id}"},
        )

        if options.get("device_name") and options["device_name"] != device.name:
            device.name = options["device_name"]
            device.save(update_fields=["name", "updated_at"])

        self._set_ai_fields(
            device,
            ai=ai,
            tank_height=options.get("tank_height"),
            full=options.get("full"),
            invert=options.get("invert"),
        )

        emails = [e.strip() for e in (options.get("email") or []) if e and e.strip()]
        for email in emails:
            AlarmNotificationRecipient.objects.get_or_create(
                device=device,
                email=email,
                defaults={"is_active": not bool(options.get("inactive"))},
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Configured {gateway_id} ({device.id}) {ai}. "
                f"Recipients added: {len(emails)}. Created device: {created}."
            )
        )

        if options.get("evaluate_latest"):
            reading = (
                AiReading.objects.filter(gateway_id=gateway_id)
                .order_by("-received_at")
                .first()
            )
            if not reading:
                raise CommandError(f"No AiReading found for gateway {gateway_id}")

            alarms = evaluate_alarms_for_reading(device, reading)
            self.stdout.write(
                self.style.WARNING(
                    f"Evaluated latest reading at {timezone.localtime(reading.received_at).isoformat()} -> {alarms}"
                )
            )
