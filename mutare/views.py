"""
Mutare LoRaWAN Flow Meter API Views.

These views serve the Mutare project's LoRaWAN-based TUF2000B flow meters.
Models are imported from the shared `api` app. Authentication uses the
unified auth system; the `project` field on UserProfile controls access.
"""

import base64
from datetime import datetime, time, timedelta

from django.db import connection
from django.db.models import Count, Max, Sum, Subquery, OuterRef, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response

from mutare.models import (
    LoRaWANDevice,
    LoRaWANGateway,
    FlowMeterReading,
    FlowMeterAlarmConfig,
    FlowMeterAlarmEvent,
    LoRaWANMessage,
)


# ---------------------------------------------------------------------------
# Devices
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def devices(request):
    """List all LoRaWAN flow meter devices with signal info."""
    qs = LoRaWANDevice.objects.all().order_by('name')
    data = []
    for d in qs:
        latest_msg = LoRaWANMessage.objects.filter(dev_eui=d.dev_eui).first()
        rssi = latest_msg.rssi if latest_msg else None
        snr = latest_msg.snr if latest_msg else None
        f_port = latest_msg.f_port if latest_msg else None
        payload_hex = ''
        bypass_active = False
        if latest_msg and latest_msg.payload_hex:
            try:
                raw = base64.b64decode(latest_msg.payload_hex)
                payload_hex = raw.hex()
                if len(raw) >= 5 and raw[1] in (0x03, 0x04):
                    bypass_active = True
            except Exception:
                payload_hex = latest_msg.payload_hex
        data.append({
            'dev_eui': d.dev_eui,
            'dev_addr': d.dev_addr,
            'name': d.name,
            'sensor_type': d.sensor_type,
            'location': d.location,
            'latitude': d.latitude,
            'longitude': d.longitude,
            'last_seen': d.last_seen.isoformat() if d.last_seen else None,
            'is_online': d.is_online,
            'created_at': d.created_at.isoformat(),
            'rssi': rssi,
            'snr': snr,
            'f_port': f_port,
            'last_payload': payload_hex,
            'bypass_active': bypass_active,
        })
    return Response(data)


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def device_detail(request, dev_eui):
    """Get or update a single LoRaWAN device."""
    try:
        device = LoRaWANDevice.objects.get(dev_eui=dev_eui)
    except LoRaWANDevice.DoesNotExist:
        return Response({'detail': 'Device not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'PATCH':
        for field in ('name', 'location', 'sensor_type'):
            if field in request.data:
                setattr(device, field, request.data[field])
        # GPS coordinates
        if 'latitude' in request.data:
            device.latitude = float(request.data['latitude'])
        if 'longitude' in request.data:
            device.longitude = float(request.data['longitude'])
        device.save()

    latest_msg = LoRaWANMessage.objects.filter(dev_eui=dev_eui).first()
    return Response({
        'dev_eui': device.dev_eui,
        'name': device.name,
        'sensor_type': device.sensor_type,
        'location': device.location,
        'latitude': device.latitude,
        'longitude': device.longitude,
        'last_seen': device.last_seen.isoformat() if device.last_seen else None,
        'is_online': device.is_online,
        'created_at': device.created_at.isoformat(),
        'rssi': latest_msg.rssi if latest_msg else None,
        'snr': latest_msg.snr if latest_msg else None,
    })


# ---------------------------------------------------------------------------
# Readings
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def readings_latest(request):
    """Get latest reading for each flow meter device."""
    latest_readings = FlowMeterReading.objects.filter(
        id__in=Subquery(
            FlowMeterReading.objects.filter(
                device__in=LoRaWANDevice.objects.all()
            ).values('device').annotate(
                latest_id=Max('id')
            ).values('latest_id')
        )
    ).select_related('device')

    data = [
        {
            'id': r.id,
            'device': r.device.dev_eui,
            'device_name': r.device.name,
            'flow_rate': r.flow_rate,
            'velocity': r.velocity,
            'total_positive': r.total_positive,
            'total_negative': r.total_negative,
            'raw_data': r.raw_data,
            'timestamp': r.timestamp.isoformat(),
        }
        for r in latest_readings
    ]
    return Response(data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def readings_history(request):
    """Get historical readings for a specific device."""
    dev_eui = request.query_params.get('device')
    if not dev_eui:
        return Response({'detail': 'device query param required'}, status=status.HTTP_400_BAD_REQUEST)

    hours = int(request.query_params.get('hours', 24))
    limit = min(int(request.query_params.get('limit', 500)), 2000)

    since = timezone.now() - timedelta(hours=hours)
    readings = FlowMeterReading.objects.filter(
        device_id=dev_eui,
        timestamp__gte=since,
    ).order_by('-timestamp')[:limit]

    data = [
        {
            'id': r.id,
            'flow_rate': r.flow_rate,
            'velocity': r.velocity,
            'total_positive': r.total_positive,
            'total_negative': r.total_negative,
            'timestamp': r.timestamp.isoformat(),
        }
        for r in readings
    ]
    return Response(data)


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def summary(request):
    """Summary stats for flow meter dashboard."""
    total_devices = LoRaWANDevice.objects.count()
    all_devices = LoRaWANDevice.objects.all()
    online = sum(1 for d in all_devices if d.is_online)
    offline = total_devices - online

    yesterday = timezone.now() - timedelta(hours=24)
    readings_24h = FlowMeterReading.objects.filter(timestamp__gte=yesterday).count()

    # Total flow volume in last 24h
    from django.db.models import Sum
    total_flow = FlowMeterReading.objects.filter(
        timestamp__gte=yesterday
    ).aggregate(total=Sum('total_positive'))['total'] or 0

    return Response({
        'total_devices': total_devices,
        'online_devices': online,
        'offline_devices': offline,
        'total_readings_24h': readings_24h,
        'total_flow_24h': round(total_flow, 2),
    })


# ---------------------------------------------------------------------------
# Raw Messages (Debug)
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def messages(request):
    """Raw LoRaWAN messages for debugging."""
    limit = min(int(request.query_params.get('limit', 50)), 200)
    dev_eui = request.query_params.get('device')

    qs = LoRaWANMessage.objects.all()
    if dev_eui:
        qs = qs.filter(dev_eui=dev_eui)
    qs = qs[:limit]

    data = [
        {
            'id': m.id,
            'dev_eui': m.dev_eui,
            'f_port': m.f_port,
            'f_cnt': m.f_cnt,
            'payload_hex': m.payload_hex,
            'rssi': m.rssi,
            'snr': m.snr,
            'timestamp': m.timestamp.isoformat(),
        }
        for m in qs
    ]
    return Response(data)


# ---------------------------------------------------------------------------
# Flow Meter Settings (per-device configuration)
# ---------------------------------------------------------------------------

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def flow_settings(request):
    """
    GET: Return all flow meter settings for the user.
    POST: Bulk-update settings across devices.
    """
    if request.method == 'GET':
        devices = LoRaWANDevice.objects.all().order_by('name')
        return Response([
            {
                'dev_eui': d.dev_eui,
                'name': d.name,
                'sensor_type': d.sensor_type,
                'location': d.location,
            }
            for d in devices
        ])

    # POST — update device names/locations in bulk
    updates = request.data  # expect list of {dev_eui, name?, location?}
    if not isinstance(updates, list):
        return Response({'detail': 'Expected a list of updates'}, status=status.HTTP_400_BAD_REQUEST)

    updated = []
    for item in updates:
        dev_eui = item.get('dev_eui')
        if not dev_eui:
            continue
        try:
            device = LoRaWANDevice.objects.get(dev_eui=dev_eui)
            if 'name' in item:
                device.name = item['name']
            if 'location' in item:
                device.location = item['location']
            device.save()
            updated.append(dev_eui)
        except LoRaWANDevice.DoesNotExist:
            continue

    return Response({'detail': f'Updated {len(updated)} devices', 'updated': updated})


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def flow_settings_detail(request, dev_eui):
    """Get or update settings for a single flow meter."""
    try:
        device = LoRaWANDevice.objects.get(dev_eui=dev_eui)
    except LoRaWANDevice.DoesNotExist:
        return Response({'detail': 'Device not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'PATCH':
        for field in ('name', 'location', 'sensor_type'):
            if field in request.data:
                setattr(device, field, request.data[field])
        device.save()

    return Response({
        'dev_eui': device.dev_eui,
        'name': device.name,
        'sensor_type': device.sensor_type,
        'location': device.location,
    })


# ---------------------------------------------------------------------------
# Dashboard APIs (mirrors the main api dashboard endpoints for LoRa data)
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_stats(request):
    """GET /api/mutare/dashboard/stats

    Aggregated statistics for the LoRa flow meter dashboard.
    Returns device counts, online status, and active alarms equivalent.
    """
    all_devices = list(LoRaWANDevice.objects.all().order_by('name'))
    total = len(all_devices)
    online = sum(1 for d in all_devices if d.is_online)
    offline = total - online

    # Active "alarms" = devices that have been offline for more than 10 minutes
    offline_devices = [d for d in all_devices if not d.is_online]

    # Get latest reading per device
    latest_ids = (
        FlowMeterReading.objects.filter(device__in=LoRaWANDevice.objects.all())
        .values('device')
        .annotate(latest_id=Max('id'))
        .values('latest_id')
    )
    latest_readings = {
        r.device_id: r
        for r in FlowMeterReading.objects.filter(id__in=Subquery(latest_ids)).select_related('device')
    }

    devices_data = []
    for d in all_devices:
        latest_msg = LoRaWANMessage.objects.filter(dev_eui=d.dev_eui).first()
        reading = latest_readings.get(d.dev_eui)
        devices_data.append({
            'dev_eui': d.dev_eui,
            'name': d.name,
            'sensor_type': d.sensor_type,
            'location': d.location,
            'last_seen': d.last_seen.isoformat() if d.last_seen else None,
            'is_online': d.is_online,
            'flow_rate': reading.flow_rate if reading else 0,
            'total_positive': reading.total_positive if reading else 0,
            'rssi': latest_msg.rssi if latest_msg else None,
            'snr': latest_msg.snr if latest_msg else None,
        })

    return Response({
        'total_devices': total,
        'online_devices': online,
        'offline_devices': offline,
        'active_alarms': len(offline_devices),
        'devices': devices_data,
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_activity(request):
    """GET /api/mutare/dashboard/activity

    Returns daily counts for the last N days based on real alarm events:
    - level_alerts: FlowMeterAlarmEvent count for flow types (low_flow, zero_flow, high_flow)
    - offline_alerts: FlowMeterAlarmEvent count for device_offline type

    Query params:
      - days: integer (default 7, max 31)
    """
    try:
        days = int(request.query_params.get('days', 7))
    except (TypeError, ValueError):
        days = 7
    days = max(1, min(days, 31))

    today = timezone.localdate()
    start_date = today - timedelta(days=days - 1)
    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), tz)

    # Flow-related alarm events per day (low_flow, zero_flow, high_flow)
    flow_types = ['low_flow', 'zero_flow', 'high_flow']
    flow_alerts_by_day = dict(
        FlowMeterAlarmEvent.objects.filter(
            triggered_at__gte=start_dt,
            event_type__in=flow_types,
        )
        .annotate(day=TruncDate('triggered_at'))
        .values('day')
        .annotate(cnt=Count('id'))
        .values_list('day', 'cnt')
    )

    # Device-offline alarm events per day
    offline_alerts_by_day = dict(
        FlowMeterAlarmEvent.objects.filter(
            triggered_at__gte=start_dt,
            event_type='device_offline',
        )
        .annotate(day=TruncDate('triggered_at'))
        .values('day')
        .annotate(cnt=Count('id'))
        .values_list('day', 'cnt')
    )

    results = []
    for i in range(days):
        d = start_date + timedelta(days=i)
        results.append({
            'date': d.isoformat(),
            'level_alerts': int(flow_alerts_by_day.get(d, 0)),
            'offline_alerts': int(offline_alerts_by_day.get(d, 0)),
        })

    return Response({'days': results})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_volume_trend(request):
    """GET /api/mutare/dashboard/volume-trend

    Returns daily total flow volume in Mega Litres (ML).

    Uses the last FlowMeterReading.total_positive per device per day
    and diffs consecutive days to get daily throughput.

    Query params:
      - days: integer (default 7, max 31)
    """
    try:
        days = int(request.query_params.get('days', 7))
    except (TypeError, ValueError):
        days = 7
    days = max(1, min(days, 31))

    today = timezone.localdate()
    start_date = today - timedelta(days=days)  # one extra day for diff
    tz = timezone.get_current_timezone()
    start_dt = timezone.make_aware(datetime.combine(start_date, time.min), tz)
    end_dt = timezone.make_aware(datetime.combine(today, time.max), tz)

    # Get the last total_positive per device per day
    # total_positive is cumulative m³, so daily volume = diff between days
    daily_totals = {}
    try:
        vendor = getattr(connection, 'vendor', None)
        if vendor == 'mysql':
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT day, SUM(last_total) AS total_m3
                    FROM (
                        SELECT
                            DATE(timestamp) AS day,
                            device_id,
                            total_positive AS last_total,
                            ROW_NUMBER() OVER (
                                PARTITION BY DATE(timestamp), device_id
                                ORDER BY timestamp DESC
                            ) AS rn
                        FROM flow_meter_readings
                        WHERE timestamp >= %s AND timestamp <= %s
                    ) t
                    WHERE rn = 1
                    GROUP BY day
                    ORDER BY day
                    """,
                    [start_dt, end_dt],
                )
                for day, total_m3 in cursor.fetchall():
                    daily_totals[day] = float(total_m3 or 0.0)
        else:
            # ORM fallback
            readings = (
                FlowMeterReading.objects.filter(timestamp__gte=start_dt, timestamp__lte=end_dt)
                .annotate(day=TruncDate('timestamp'))
                .values('day', 'device')
                .annotate(max_total=Max('total_positive'))
                .values('day')
                .annotate(total_m3=Sum('max_total'))
                .order_by('day')
            )
            for row in readings:
                daily_totals[row['day']] = float(row.get('total_m3') or 0.0)
    except Exception:
        daily_totals = {}

    # Convert cumulative totals to daily diffs, or use raw totals
    sorted_days = sorted(daily_totals.keys())
    daily_flow = {}
    for idx, d in enumerate(sorted_days):
        if idx == 0:
            # First day: use the total as-is (or 0 if no prior reference)
            daily_flow[d] = daily_totals[d]
        else:
            prev = sorted_days[idx - 1]
            diff = daily_totals[d] - daily_totals[prev]
            daily_flow[d] = max(0, diff)

    # Build output for the requested days (excluding the extra day used for diff)
    output_start = today - timedelta(days=days - 1)
    results = []
    for i in range(days):
        d = output_start + timedelta(days=i)
        m3 = float(daily_flow.get(d, 0.0))
        total_ml = m3 / 1000.0  # m³ to ML (1 ML = 1000 m³)
        results.append({
            'date': d.isoformat(),
            'total_ml': round(total_ml, 6),
        })

    return Response({'days': results, 'computed_at': timezone.now().isoformat()})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_total_volume(request):
    """GET /api/mutare/dashboard/total-volume

    Returns current cumulative total flow across all meters in ML.
    Uses the latest total_positive from each device.
    """
    latest_ids = (
        FlowMeterReading.objects.filter(device__in=LoRaWANDevice.objects.all())
        .values('device')
        .annotate(latest_id=Max('id'))
        .values('latest_id')
    )
    latest_readings = FlowMeterReading.objects.filter(id__in=Subquery(latest_ids))

    total_m3 = sum(r.total_positive for r in latest_readings)
    total_ml = total_m3 / 1000.0  # 1 ML = 1000 m³

    return Response({
        'total_m3': round(total_m3, 3),
        'total_ml': round(total_ml, 6),
        'total_liters': round(total_m3 * 1000, 2),
        'computed_at': timezone.now().isoformat(),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def gateways(request):
    """GET /api/mutare/gateways

    Returns LoRaWAN device statuses in the same format as the
    main gateway status endpoint expects.
    """
    all_devices = LoRaWANDevice.objects.all().order_by('name')

    # Count readings per device
    reading_counts = dict(
        FlowMeterReading.objects.values('device')
        .annotate(cnt=Count('id'))
        .values_list('device', 'cnt')
    )

    data = []
    for d in all_devices:
        data.append({
            'gateway_id': d.dev_eui,
            'name': d.name,
            'is_online': d.is_online,
            'last_seen': d.last_seen.isoformat() if d.last_seen else None,
            'message_count': reading_counts.get(d.dev_eui, 0),
        })

    return Response(data)


# ---------------------------------------------------------------------------
# Gateway Config (editable gateway metadata)
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def gateway_config_list(request):
    """GET /api/mutare/gateway-config

    Returns all LoRaWAN gateway registrations with editable metadata.
    Includes computed is_online and last_seen from child flow meters.
    """
    gateways = LoRaWANGateway.objects.all().order_by('gateway_id')

    # Total messages across all flow meters
    total_messages = FlowMeterReading.objects.count()

    data = []
    for gw in gateways:
        data.append({
            'gateway_id': gw.gateway_id,
            'name': gw.name,
            'latitude': gw.latitude,
            'longitude': gw.longitude,
            'location': gw.location,
            'flow_meter_count': gw.flow_meter_count,
            'is_online': gw.is_online,
            'last_seen': gw.last_seen.isoformat() if gw.last_seen else None,
            'message_count': total_messages,
        })

    return Response(data)


@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def gateway_config_update(request, gateway_id):
    """PATCH /api/mutare/gateway-config/<gateway_id>

    Update editable gateway fields (name, latitude, longitude, location).
    """
    try:
        gw = LoRaWANGateway.objects.get(gateway_id=gateway_id)
    except LoRaWANGateway.DoesNotExist:
        return Response({'detail': 'Gateway not found'}, status=status.HTTP_404_NOT_FOUND)

    for field in ('name', 'latitude', 'longitude', 'location'):
        if field in request.data:
            setattr(gw, field, request.data[field])
    gw.save()

    return Response({
        'gateway_id': gw.gateway_id,
        'name': gw.name,
        'latitude': gw.latitude,
        'longitude': gw.longitude,
        'location': gw.location,
        'flow_meter_count': gw.flow_meter_count,
        'is_online': gw.is_online,
        'last_seen': gw.last_seen.isoformat() if gw.last_seen else None,
    })


# ---------------------------------------------------------------------------
# Flow Meter Alarm Config
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def alarm_config_list(request):
    """GET /api/mutare/alarm-config

    Returns alarm configuration for all flow meter devices.
    Creates default configs for devices that don't have one yet.
    """
    devices_qs = LoRaWANDevice.objects.all().order_by('name')
    data = []
    for d in devices_qs:
        try:
            cfg = FlowMeterAlarmConfig.objects.get(device=d)
        except FlowMeterAlarmConfig.DoesNotExist:
            cfg = None

        data.append({
            'dev_eui': d.dev_eui,
            'name': d.name,
            'enabled': cfg.enabled if cfg else True,
            'low_flow_threshold': cfg.low_flow_threshold if cfg else 5.0,
            'max_flow_rate': cfg.max_flow_rate if cfg else 100.0,
            'reminder_interval_seconds': cfg.reminder_interval_seconds if cfg else 3600,
        })

    return Response(data)


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def alarm_config_detail(request, dev_eui):
    """GET/PATCH /api/mutare/alarm-config/<dev_eui>

    Get or update alarm configuration for a specific device.
    """
    try:
        device = LoRaWANDevice.objects.get(dev_eui=dev_eui)
    except LoRaWANDevice.DoesNotExist:
        return Response({'detail': 'Device not found'}, status=status.HTTP_404_NOT_FOUND)

    cfg, created = FlowMeterAlarmConfig.objects.get_or_create(
        device=device,
        defaults={
            'enabled': True,
            'low_flow_threshold': 5.0,
            'max_flow_rate': 100.0,
            'reminder_interval_seconds': 3600,
        }
    )

    if request.method == 'PATCH':
        for field in ('enabled', 'low_flow_threshold', 'max_flow_rate', 'reminder_interval_seconds'):
            if field in request.data:
                setattr(cfg, field, request.data[field])
        cfg.save()

    return Response({
        'dev_eui': device.dev_eui,
        'name': device.name,
        'enabled': cfg.enabled,
        'low_flow_threshold': cfg.low_flow_threshold,
        'max_flow_rate': cfg.max_flow_rate,
        'reminder_interval_seconds': cfg.reminder_interval_seconds,
    })


# ---------------------------------------------------------------------------
# Flow Meter Alarm Events
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def alarm_events(request):
    """GET /api/mutare/alarm-events

    List alarm events. Supports query params:
    - dev_eui: filter by device
    - resolved: 'true'/'false' to filter by resolved status
    - limit: max results (default 50)
    """
    qs = FlowMeterAlarmEvent.objects.select_related('device').all()

    dev_eui = request.query_params.get('dev_eui')
    if dev_eui:
        qs = qs.filter(device__dev_eui=dev_eui)

    resolved = request.query_params.get('resolved')
    if resolved is not None:
        qs = qs.filter(resolved=resolved.lower() in ('true', '1', 'yes'))

    limit = min(int(request.query_params.get('limit', 50)), 200)
    qs = qs[:limit]

    data = []
    for e in qs:
        data.append({
            'id': e.id,
            'dev_eui': e.device_id,
            'device_name': e.device.name if e.device else '',
            'event_type': e.event_type,
            'triggered_at': e.triggered_at.isoformat(),
            'current_value': e.current_value,
            'threshold_value': e.threshold_value,
            'message': e.message,
            'acknowledged': e.acknowledged,
            'acknowledged_at': e.acknowledged_at.isoformat() if e.acknowledged_at else None,
            'resolved': e.resolved,
            'resolved_at': e.resolved_at.isoformat() if e.resolved_at else None,
            'emails_sent_count': e.emails_sent_count,
            'last_email_sent_at': e.last_email_sent_at.isoformat() if e.last_email_sent_at else None,
        })

    return Response(data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def alarm_event_acknowledge(request, event_id):
    """POST /api/mutare/alarm-events/<id>/ack

    Acknowledge an alarm event.
    """
    try:
        event = FlowMeterAlarmEvent.objects.get(id=event_id)
    except FlowMeterAlarmEvent.DoesNotExist:
        return Response({'detail': 'Alarm event not found'}, status=status.HTTP_404_NOT_FOUND)

    if not event.acknowledged:
        event.acknowledged = True
        event.acknowledged_at = timezone.now()
        event.save(update_fields=['acknowledged', 'acknowledged_at'])

    return Response({
        'id': event.id,
        'acknowledged': event.acknowledged,
        'acknowledged_at': event.acknowledged_at.isoformat() if event.acknowledged_at else None,
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def alarm_summary(request):
    """GET /api/mutare/alarm-summary?days=7

    Returns a rich summary of alarms for the Alarms dashboard:
      - distribution: count by event_type (for pie chart)
      - lifecycle: triggered / acknowledged / resolved / monitoring (for cycle diagram)
      - trend: per-day counts over the last N days (for area stream chart)
      - active_count, active_by_type, active_by_device (legacy compat)
    """
    days = min(int(request.query_params.get('days', 7)), 90)
    now = timezone.now()
    window_start = now - timedelta(days=days)

    # Active (unresolved) events
    active_events = FlowMeterAlarmEvent.objects.filter(resolved=False).select_related('device')

    by_type = {}
    by_device = {}
    for e in active_events:
        by_type[e.event_type] = by_type.get(e.event_type, 0) + 1
        dev_name = e.device.name if e.device else e.device_id
        if dev_name not in by_device:
            by_device[dev_name] = []
        by_device[dev_name].append({
            'id': e.id,
            'event_type': e.event_type,
            'triggered_at': e.triggered_at.isoformat(),
            'current_value': e.current_value,
        })

    total_alarms_24h = FlowMeterAlarmEvent.objects.filter(
        triggered_at__gte=now - timedelta(hours=24)
    ).count()

    total_emails_24h = FlowMeterAlarmEvent.objects.filter(
        last_email_sent_at__gte=now - timedelta(hours=24)
    ).aggregate(total=Sum('emails_sent_count'))['total'] or 0

    # --- Distribution (pie chart) ---
    # Group all events in the window by type
    window_events = FlowMeterAlarmEvent.objects.filter(triggered_at__gte=window_start)
    type_counts = dict(
        window_events.values_list('event_type').annotate(c=Count('id')).values_list('event_type', 'c')
    )
    distribution = {
        'low_flow': type_counts.get('low_flow', 0),
        'zero_flow': type_counts.get('zero_flow', 0),
        'high_flow': type_counts.get('high_flow', 0),
        'device_offline': type_counts.get('device_offline', 0),
    }

    # --- Lifecycle (cycle diagram) ---
    total_devices = LoRaWANDevice.objects.count()
    triggered_devices = active_events.filter(acknowledged=False).values('device').distinct().count()
    acknowledged_devices = active_events.filter(acknowledged=True).values('device').distinct().count()
    resolved_devices = FlowMeterAlarmEvent.objects.filter(
        resolved=True, resolved_at__gte=window_start
    ).values('device').distinct().count()
    monitoring_devices = max(0, total_devices - triggered_devices - acknowledged_devices)

    lifecycle = {
        'triggered_devices': triggered_devices,
        'acknowledged_devices': acknowledged_devices,
        'resolved_devices': resolved_devices,
        'monitoring_devices': monitoring_devices,
        'total_devices': total_devices,
    }

    # --- Weekly trend (area stream chart) ---
    weekday_names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    trend_qs = (
        window_events
        .annotate(date=TruncDate('triggered_at'))
        .values('date', 'event_type')
        .annotate(count=Count('id'))
        .order_by('date')
    )
    trend_map = {}  # date_str -> {flow_alerts, offline_alerts}
    for row in trend_qs:
        ds = row['date'].isoformat()
        if ds not in trend_map:
            trend_map[ds] = {'flow_alerts': 0, 'offline_alerts': 0}
        if row['event_type'] == 'device_offline':
            trend_map[ds]['offline_alerts'] += row['count']
        else:
            trend_map[ds]['flow_alerts'] += row['count']

    trend = []
    for i in range(days):
        d = (now - timedelta(days=days - 1 - i)).date()
        ds = d.isoformat()
        entry = trend_map.get(ds, {'flow_alerts': 0, 'offline_alerts': 0})
        trend.append({
            'date': ds,
            'name': weekday_names[d.weekday()],
            'flowAlerts': entry['flow_alerts'],
            'offlineAlerts': entry['offline_alerts'],
        })

    return Response({
        'active_count': active_events.count(),
        'active_by_type': by_type,
        'active_by_device': by_device,
        'total_alarms_24h': total_alarms_24h,
        'total_emails_24h': total_emails_24h,
        'distribution': distribution,
        'lifecycle': lifecycle,
        'trend': trend,
    })


# ---------------------------------------------------------------------------
# Report Data
# ---------------------------------------------------------------------------

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def report_devices(request):
    """GET /api/mutare/report/devices

    Returns LoRaWAN devices for report device selection.
    Each device includes its synced name and latest reading summary.
    """
    devices = LoRaWANDevice.objects.all().order_by('name')
    result = []
    for d in devices:
        latest = FlowMeterReading.objects.filter(device=d).order_by('-timestamp').first()
        result.append({
            'dev_eui': d.dev_eui,
            'name': d.name,
            'sensor_type': d.sensor_type,
            'location': d.location or '',
            'is_online': d.is_online,
            'last_seen': d.last_seen.isoformat() if d.last_seen else None,
            'latest_flow_rate': latest.flow_rate if latest else None,
            'latest_total_positive': latest.total_positive if latest else None,
        })
    return Response(result)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def report_data(request):
    """GET /api/mutare/report/data

    Returns flow meter readings for report generation.

    Query params:
      - devices: comma-separated list of dev_eui values (required)
      - start_date: ISO datetime string
      - end_date: ISO datetime string
      - limit: max readings per device (default 5000, max 10000)
    """
    devices_param = request.query_params.get('devices', '')
    if not devices_param:
        return Response({'detail': 'devices query param required (comma-separated dev_eui list)'},
                        status=status.HTTP_400_BAD_REQUEST)

    dev_euis = [d.strip() for d in devices_param.split(',') if d.strip()]
    if not dev_euis:
        return Response({'detail': 'No valid device EUIs provided'}, status=status.HTTP_400_BAD_REQUEST)

    start_date = request.query_params.get('start_date')
    end_date = request.query_params.get('end_date')
    limit = min(int(request.query_params.get('limit', 5000)), 10000)

    # Build query
    qs = FlowMeterReading.objects.filter(device_id__in=dev_euis).select_related('device')

    if start_date:
        try:
            qs = qs.filter(timestamp__gte=datetime.fromisoformat(start_date.replace('Z', '+00:00')))
        except (ValueError, TypeError):
            pass
    if end_date:
        try:
            qs = qs.filter(timestamp__lte=datetime.fromisoformat(end_date.replace('Z', '+00:00')))
        except (ValueError, TypeError):
            pass

    qs = qs.order_by('timestamp')[:limit * len(dev_euis)]

    readings = []
    for r in qs:
        readings.append({
            'id': r.id,
            'dev_eui': r.device_id,
            'device_name': r.device.name if r.device else r.device_id,
            'location': r.device.location if r.device else '',
            'flow_rate': r.flow_rate,
            'velocity': r.velocity,
            'total_positive': r.total_positive,
            'total_negative': r.total_negative,
            'total_positive_liters': r.total_positive * 1000,  # m³ → L
            'total_negative_liters': r.total_negative * 1000,  # m³ → L
            'flow_rate_lph': r.flow_rate * 1000,  # m³/h → L/h
            'timestamp': r.timestamp.isoformat(),
        })

    return Response(readings)
