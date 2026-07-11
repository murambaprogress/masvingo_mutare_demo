"""
Management command to poll TUF2000B flow meters via LoRaWAN downlinks.

Usage:
    # Poll once with default registers
    python manage.py poll_tuf2000b 479196a50041004b

    # Poll all registered LoRaWAN devices continuously every 2 minutes
    python manage.py poll_tuf2000b --all --interval 120

    # Poll specific registers
    python manage.py poll_tuf2000b 479196a50041004b --register 1 --count 6

    # Continuous polling every 5 minutes
    python manage.py poll_tuf2000b 479196a50041004b --interval 300
"""

import time
import signal
import logging
from django.core.management.base import BaseCommand

logger = logging.getLogger('ingestion')


# TUF2000B Modbus Register Definitions (common addresses)
# NOTE: Actual addresses may vary by firmware version - check your meter's manual
TUF2000B_REGISTERS = {
    'flow_rate': {
        'address': 1,        # Register starting address
        'count': 2,          # 2 registers = 32-bit float (m³/h)
        'description': 'Flow rate (m³/h)',
    },
    'velocity': {
        'address': 3,        # After flow_rate
        'count': 2,          # 32-bit float (m/s)
        'description': 'Flow velocity (m/s)',
    },
    'total_positive': {
        'address': 9,
        'count': 2,          # 32-bit value
        'description': 'Positive total flow (m³)',
    },
    'total_negative': {
        'address': 11,
        'count': 2,
        'description': 'Negative total flow (m³)',
    },
    'signal_quality': {
        'address': 92,
        'count': 2,
        'description': 'Signal quality (%)',
    },
}


class Command(BaseCommand):
    help = 'Poll TUF2000B flow meters via LoRaWAN Modbus downlinks'

    def add_arguments(self, parser):
        parser.add_argument(
            'dev_eui',
            type=str,
            nargs='?',
            default=None,
            help='Device EUI of the RS485-LoRaWAN converter (e.g., 479196a50041004b)'
        )
        parser.add_argument(
            '--all',
            action='store_true',
            dest='all_devices',
            help='Poll ALL registered LoRaWAN devices'
        )
        parser.add_argument(
            '--slave-address',
            type=int,
            default=1,
            help='Modbus slave address (default: 1)'
        )
        parser.add_argument(
            '--register',
            type=int,
            default=1,
            help='Starting register address (default: 1 for flow rate)'
        )
        parser.add_argument(
            '--count',
            type=int,
            default=6,
            help='Number of registers to read (default: 6 for flow + velocity + spacing)'
        )
        parser.add_argument(
            '--function',
            type=int,
            choices=[3, 4],
            default=3,
            help='Modbus function code: 3=holding, 4=input registers (default: 3)'
        )
        parser.add_argument(
            '--f-port',
            type=int,
            default=1,
            help='LoRaWAN port (default: 1)'
        )
        parser.add_argument(
            '--interval',
            type=int,
            default=0,
            help='Polling interval in seconds. 0=poll once (default: 0)'
        )
        parser.add_argument(
            '--preset',
            choices=list(TUF2000B_REGISTERS.keys()),
            help='Use preset register definition'
        )

    def handle(self, *args, **options):
        from ingestion.services.lorawan_downlink import get_downlink_service
        from mutare.models import LoRaWANDevice

        all_devices = options.get('all_devices', False)
        dev_eui = options['dev_eui']

        if not all_devices and not dev_eui:
            self.stderr.write(self.style.ERROR("Provide a dev_eui or use --all"))
            return

        slave_address = options['slave_address']
        register = options['register']
        count = options['count']
        function_code = options['function']
        f_port = options['f_port']
        interval = options['interval']
        preset = options['preset']

        # Apply preset if specified
        if preset:
            preset_def = TUF2000B_REGISTERS[preset]
            register = preset_def['address']
            count = preset_def['count']
            self.stdout.write(f"Using preset '{preset}': {preset_def['description']}")

        downlink_service = get_downlink_service()

        # Resolve target devices
        if all_devices:
            dev_euis = list(
                LoRaWANDevice.objects.values_list('dev_eui', flat=True)
            )
            if not dev_euis:
                self.stderr.write(self.style.ERROR("No LoRaWAN devices registered"))
                return
            self.stdout.write(self.style.SUCCESS(
                f"Registered {len(dev_euis)} device(s) (will poll online ones only)"
            ))
        else:
            dev_euis = [dev_eui]
            self.stdout.write(self.style.SUCCESS(
                f"Polling TUF2000B via {dev_eui}\n"
                f"  Slave: {slave_address}, Registers: {register}-{register+count-1}, "
                f"Function: 0x{function_code:02X}"
            ))

        if interval > 0:
            self.stdout.write(f"Auto-polling every {interval}s (Ctrl+C to stop)")

        self._running = True

        def signal_handler(sig, frame):
            self.stdout.write("\nStopping...")
            self._running = False

        signal.signal(signal.SIGINT, signal_handler)
        signal.signal(signal.SIGTERM, signal_handler)

        poll_count = 0
        while self._running:
            poll_count += 1

            # Re-fetch devices each cycle when polling --all
            if all_devices:
                all_euis = list(
                    LoRaWANDevice.objects.values_list('dev_eui', flat=True)
                )
                if not all_euis:
                    self.stdout.write(f"[Poll #{poll_count}] No devices registered, skipping")
                else:
                    targets = all_euis
                    online_count = sum(1 for d in LoRaWANDevice.objects.all() if d.is_online)
                    self.stdout.write(
                        f"[Poll #{poll_count}] Polling {len(targets)} devices "
                        f"({online_count} online)"
                    )
            else:
                targets = dev_euis

            for target_eui in targets:
                self.stdout.write(f"\n[Poll #{poll_count}] {target_eui}: Sending Modbus read...")

                success = downlink_service.send_modbus_read(
                    dev_eui=target_eui,
                    slave_address=slave_address,
                    register_start=register,
                    register_count=count,
                    function_code=function_code,
                    f_port=f_port,
                )

                if success:
                    self.stdout.write(self.style.SUCCESS(f"  {target_eui}: Downlink queued"))
                else:
                    self.stdout.write(self.style.ERROR(f"  {target_eui}: Failed to queue downlink"))

            if interval <= 0:
                break

            self.stdout.write(f"  Next poll in {interval}s...")

            # Sleep in small intervals for responsive shutdown
            elapsed = 0
            while self._running and elapsed < interval:
                time.sleep(min(1, interval - elapsed))
                elapsed += 1

        self.stdout.write(self.style.SUCCESS(f"\nCompleted {poll_count} poll cycle(s)"))
