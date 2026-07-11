"""
Django management command to run MQTT listeners.
Usage: python manage.py run_mqtt_listeners [--gateway GATEWAY_ID]
"""

import signal
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.core.management.base import BaseCommand

from ingestion.gateway_9YA123F0TFZ69A7T.listener import GatewayAListener
from ingestion.gateway_AZ805X1845U5C7DL.listener import GatewayBListener
from ingestion.gateway_lorawan.listener import LoRaWANListener


class Command(BaseCommand):
    help = 'Run MQTT listeners for all configured gateways'
    
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.listeners = []
        self.running = True
    
    def add_arguments(self, parser):
        parser.add_argument(
            '--gateway',
            type=str,
            help='Run only a specific gateway listener. Use --list to see available IDs.',
        )
        parser.add_argument(
            '--list',
            action='store_true',
            help='List available gateways',
        )
    
    def handle(self, *args, **options):
        catalog = self._available_listeners()

        # Handle list option
        if options.get('list'):
            self.stdout.write("Available gateways:")
            for gateway_id, meta in catalog.items():
                self.stdout.write(f"  - {gateway_id} ({meta['label']})")
            return
        
        # Setup signal handlers for graceful shutdown
        signal.signal(signal.SIGINT, self._signal_handler)
        signal.signal(signal.SIGTERM, self._signal_handler)
        
        # Determine which listeners to run
        gateway_filter = options.get('gateway')
        
        if gateway_filter:
            if gateway_filter not in catalog:
                self.stderr.write(f"Unknown gateway: {gateway_filter}")
                self.stderr.write("Use --list to see available gateways")
                sys.exit(1)
            self.listeners = [catalog[gateway_filter]['factory']()]
        else:
            # Run all listeners
            self.listeners = [entry['factory']() for entry in catalog.values()]
        
        self.stdout.write(self.style.SUCCESS(
            f"Starting {len(self.listeners)} MQTT listener(s)..."
        ))
        
        # Run listeners in separate threads
        with ThreadPoolExecutor(max_workers=len(self.listeners)) as executor:
            futures = []
            for listener in self.listeners:
                self.stdout.write(f"  - {listener.gateway_id}")
                future = executor.submit(self._run_listener, listener)
                futures.append(future)
            
            self.stdout.write(self.style.SUCCESS("All listeners started. Press Ctrl+C to stop."))
            
            # Wait for all listeners (they run forever until stopped)
            try:
                for future in futures:
                    future.result()
            except KeyboardInterrupt:
                pass
        
        self.stdout.write(self.style.SUCCESS("All listeners stopped."))
    
    def _available_listeners(self):
        catalog = {
            '9YA123F0TFZ69A7T': {'label': 'Gateway A', 'factory': GatewayAListener},
            'AZ805X1845U5C7DL': {'label': 'Gateway B', 'factory': GatewayBListener},
        }

        lorawan_cfg = getattr(settings, 'LORAWAN_MQTT_CONFIG', {})
        if lorawan_cfg.get('ENABLED'):
            catalog[lorawan_cfg.get('GATEWAY_ID', 'LORAWAN_CHIRPSTACK')] = {
                'label': lorawan_cfg.get('LABEL', 'LoRaWAN (ChirpStack)'),
                'factory': LoRaWANListener,
            }

        return catalog

    def _run_listener(self, listener):
        """Run a single listener."""
        try:
            listener.run_forever()
        except Exception as e:
            self.stderr.write(f"Listener {listener.gateway_id} error: {e}")
    
    def _signal_handler(self, signum, frame):
        """Handle shutdown signals."""
        self.stdout.write("\nShutting down listeners...")
        self.running = False
        
        for listener in self.listeners:
            try:
                listener.stop()
            except Exception as e:
                self.stderr.write(f"Error stopping {listener.gateway_id}: {e}")
        
        sys.exit(0)
