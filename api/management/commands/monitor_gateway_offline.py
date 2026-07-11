from __future__ import annotations

import time

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from api.services.gateway_offline_alerts import (
    mark_stale_gateways_offline,
)


class Command(BaseCommand):
    help = "Monitors gateway status and sends offline alert emails (once per offline period + hourly reminders)."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Run a single check and exit")
        parser.add_argument("--interval", type=int, default=60, help="Polling interval in seconds (default: 60)")

    def handle(self, *args, **options):
        once = bool(options["once"])
        interval = int(options["interval"])

        offline_after_seconds = int(getattr(settings, "GATEWAY_OFFLINE_AFTER_SECONDS", 3600) or 3600)

        while True:
            now = timezone.now()
            mark_stale_gateways_offline(offline_after_seconds=offline_after_seconds, now=now)

            if once:
                return

            time.sleep(max(5, interval))
