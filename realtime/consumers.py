"""
WebSocket consumers for realtime dashboard updates.
"""

import json
import logging
from channels.generic.websocket import AsyncWebsocketConsumer

logger = logging.getLogger('realtime')


class ReadingsConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for realtime tank readings.
    
    Connect to:
    - /ws/readings/ - All gateway readings
    - /ws/readings/<gateway_id>/ - Specific gateway readings
    """
    
    async def connect(self):
        """Handle WebSocket connection."""
        # Get gateway_id from URL route, if specified
        self.gateway_id = self.scope['url_route']['kwargs'].get('gateway_id', None)
        self.device_id = self.scope['url_route']['kwargs'].get('device_id', None)
        
        # Determine which group(s) to join
        if self.device_id:
            self.group_name = f'readings_device_{self.device_id}'
        elif self.gateway_id:
            # Join gateway-specific group
            self.group_name = f'readings_{self.gateway_id}'
        else:
            # Join combined group for all readings
            self.group_name = 'readings_all'
        
        # Join the channel group
        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name
        )
        
        await self.accept()
        
        logger.info(f"WebSocket connected: {self.group_name}")
        
        # Send initial connection confirmation
        await self.send(text_data=json.dumps({
            'event': 'connected',
            'group': self.group_name,
            'message': 'Subscribed to realtime readings'
        }))
    
    async def disconnect(self, close_code):
        """Handle WebSocket disconnection."""
        # Leave the channel group
        await self.channel_layer.group_discard(
            self.group_name,
            self.channel_name
        )
        
        logger.info(f"WebSocket disconnected: {self.group_name} (code: {close_code})")
    
    async def receive(self, text_data):
        """Handle incoming WebSocket messages from client."""
        try:
            data = json.loads(text_data)
            command = data.get('command')
            
            if command == 'ping':
                await self.send(text_data=json.dumps({
                    'event': 'pong'
                }))
            elif command == 'subscribe':
                # Client can request subscription change
                new_gateway = data.get('gateway_id')
                if new_gateway:
                    # Leave current group
                    await self.channel_layer.group_discard(
                        self.group_name,
                        self.channel_name
                    )
                    # Join new group
                    self.gateway_id = new_gateway
                    self.group_name = f'readings_{new_gateway}'
                    await self.channel_layer.group_add(
                        self.group_name,
                        self.channel_name
                    )
                    await self.send(text_data=json.dumps({
                        'event': 'subscribed',
                        'group': self.group_name
                    }))
            else:
                await self.send(text_data=json.dumps({
                    'event': 'error',
                    'message': f'Unknown command: {command}'
                }))
                
        except json.JSONDecodeError:
            await self.send(text_data=json.dumps({
                'event': 'error',
                'message': 'Invalid JSON'
            }))
    
    async def reading_update(self, event):
        """
        Handle reading update from channel layer.
        Called when MQTT listener broadcasts new data.
        """
        # Forward the message to WebSocket client
        await self.send(text_data=json.dumps(event.get('payload', {
            'event': event.get('event', 'reading'),
        })))


class GatewayStatusConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for gateway status updates.
    
    Connect to: /ws/status/
    """
    
    async def connect(self):
        """Handle WebSocket connection."""
        self.group_name = 'gateway_status'
        
        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name
        )
        
        await self.accept()
        
        await self.send(text_data=json.dumps({
            'event': 'connected',
            'message': 'Subscribed to gateway status updates'
        }))
    
    async def disconnect(self, close_code):
        """Handle WebSocket disconnection."""
        await self.channel_layer.group_discard(
            self.group_name,
            self.channel_name
        )
    
    async def gateway_status(self, event):
        """Handle gateway status update."""
        await self.send(text_data=json.dumps({
            'event': 'status',
            'gateway_id': event.get('gateway_id'),
            'is_online': event.get('is_online'),
            'last_seen': event.get('last_seen'),
        }))
