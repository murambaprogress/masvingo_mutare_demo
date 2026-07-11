"""
Flow Meter Alarm Service.

Checks each new FlowMeterReading against configured thresholds and
sends email notifications to registered recipients.

Alarm types:
  - zero_flow:  flow_rate == 0 (pipe may be blocked or sensor offline)
  - low_flow:   0 < flow_rate < low_flow_threshold
  - high_flow:  flow_rate > max_flow_rate

Throttling:
  - Only one active (unresolved) alarm per device per alarm type at a time.
  - Reminder emails respect the configured reminder_interval_seconds.
  - Alarms auto-resolve when the reading returns to the normal range.
"""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Optional

from django.conf import settings as django_settings
from django.core.mail import send_mail
from django.utils import timezone

from mutare.models import (
    FlowMeterAlarmConfig,
    FlowMeterAlarmEvent,
    FlowMeterReading,
    LoRaWANDevice,
)

logger = logging.getLogger('ingestion')

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
DEFAULT_LOW_FLOW_THRESHOLD = 5.0      # L/h (= 0.005 m³/h)
DEFAULT_MAX_FLOW_RATE = 100.0         # L/h (= 0.1 m³/h)
DEFAULT_REMINDER_INTERVAL = 3600      # seconds

# Litres conversion factor: the readings are stored in m³/h,
# but thresholds from the frontend are in Litres/h.
# We convert the reading to L/h before comparison.
M3_TO_LITRES = 1000.0


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_alarm_config(device: LoRaWANDevice) -> dict:
    """Load alarm config for a device.

    Priority:
    1. FlowMeterAlarmConfig model (mutare DB)
    2. UserSettings.sensor_settings (default DB) — legacy / fallback
    3. Hard-coded defaults
    """
    # 1. Try mutare-native config
    try:
        cfg = FlowMeterAlarmConfig.objects.get(device=device)
        return {
            'enabled': cfg.enabled,
            'low_flow_threshold': cfg.low_flow_threshold,
            'max_flow_rate': cfg.max_flow_rate,
            'reminder_interval_seconds': cfg.reminder_interval_seconds,
        }
    except FlowMeterAlarmConfig.DoesNotExist:
        pass

    # 2. Fall back to UserSettings.sensor_settings (default DB)
    try:
        from api.models import UserSettings
        gateway_id = f"LORAWAN_{device.dev_eui.upper()}"
        # Only consider settings from users assigned to the mutare project
        settings_obj = (
            UserSettings.objects
            .filter(user__profile__project='mutare')
            .order_by('-updated_at')
            .first()
        )
        if settings_obj and settings_obj.sensor_settings:
            key = f"{gateway_id}_AI1"
            ss = settings_obj.sensor_settings.get(key, {})
            if ss:
                return {
                    'enabled': True,
                    'low_flow_threshold': float(ss.get('lowFlowAlarm', DEFAULT_LOW_FLOW_THRESHOLD)),
                    'max_flow_rate': float(ss.get('maxFlowRate', DEFAULT_MAX_FLOW_RATE)),
                    'reminder_interval_seconds': int(
                        ss.get('alarmReminderIntervalSeconds',
                               getattr(django_settings, 'ALARM_REMINDER_INTERVAL_SECONDS',
                                       DEFAULT_REMINDER_INTERVAL))
                    ),
                }
    except Exception as exc:
        logger.debug(f"[alarm] Could not read UserSettings for {device.dev_eui}: {exc}")

    # 3. Defaults
    return {
        'enabled': True,
        'low_flow_threshold': DEFAULT_LOW_FLOW_THRESHOLD,
        'max_flow_rate': DEFAULT_MAX_FLOW_RATE,
        'reminder_interval_seconds': int(
            getattr(django_settings, 'ALARM_REMINDER_INTERVAL_SECONDS', DEFAULT_REMINDER_INTERVAL)
        ),
    }


def _get_recipients(device: LoRaWANDevice) -> list[str]:
    """Get email recipients for a device's alarms.

    Looks up AlarmNotificationRecipient records linked to the Device
    in the default DB whose gateway_id matches LORAWAN_{dev_eui}.
    Also includes project admins (staff users).
    """
    emails: set[str] = set()

    gateway_id = f"LORAWAN_{device.dev_eui.upper()}"

    # 1. AlarmNotificationRecipient from default DB
    try:
        from api.models import AlarmNotificationRecipient, Device as ApiDevice
        try:
            api_device = ApiDevice.objects.get(gateway_id=gateway_id)
            recipients = AlarmNotificationRecipient.objects.filter(
                device=api_device, is_active=True
            )
            for r in recipients:
                if r.email:
                    emails.add(r.email.strip().lower())
        except ApiDevice.DoesNotExist:
            logger.debug(f"[alarm] No Device in default DB for gateway_id={gateway_id}")
    except Exception as exc:
        logger.warning(f"[alarm] Failed to load AlarmNotificationRecipient: {exc}")

    # 2. Staff users assigned to the 'mutare' project only
    try:
        from django.contrib.auth import get_user_model
        from api.models import UserProfile
        User = get_user_model()
        for u in User.objects.filter(is_staff=True, is_active=True):
            if not u.email:
                continue
            # Only include staff assigned to the mutare project
            try:
                if u.profile.project != 'mutare':
                    continue
            except UserProfile.DoesNotExist:
                continue
            emails.add(u.email.strip().lower())
    except Exception as exc:
        logger.debug(f"[alarm] Could not load staff users: {exc}")

    return list(emails)


def _device_display_name(device: LoRaWANDevice) -> str:
    """Friendly name for use in email subjects/body."""
    return device.name or f"Device {device.dev_eui}"


def _send_alarm_email(
    *,
    device: LoRaWANDevice,
    event: FlowMeterAlarmEvent,
    recipients: list[str],
    is_reminder: bool = False,
):
    """Send alarm notification email."""
    if not recipients:
        logger.info(f"[alarm] No recipients for {device.dev_eui} — skipping email")
        return

    device_name = _device_display_name(device)
    site_name = getattr(django_settings, 'SITE_NAME', 'Chirongo Cloud')
    frontend_url = getattr(django_settings, 'FRONTEND_URL', 'http://localhost:3000')

    event_labels = {
        FlowMeterAlarmEvent.TYPE_ZERO_FLOW: 'ZERO FLOW',
        FlowMeterAlarmEvent.TYPE_LOW_FLOW: 'LOW FLOW',
        FlowMeterAlarmEvent.TYPE_HIGH_FLOW: 'HIGH FLOW',
        FlowMeterAlarmEvent.TYPE_DEVICE_OFFLINE: 'DEVICE OFFLINE',
    }
    alarm_label = event_labels.get(event.event_type, event.event_type.upper())
    reminder_tag = ' [REMINDER]' if is_reminder else ''

    subject = f"[{site_name}] {alarm_label} ALARM{reminder_tag} — {device_name}"

    # Convert m³/h values to Litres/h for display
    current_l = event.current_value * M3_TO_LITRES
    threshold_l = event.threshold_value * M3_TO_LITRES

    body = f"""
{alarm_label} ALARM{reminder_tag}
{'=' * 50}

Device:      {device_name}
Alarm Type:  {alarm_label}
Flow Rate:   {current_l:.1f} L/h ({event.current_value:.4f} m³/h)
Threshold:   {threshold_l:.1f} L/h
Triggered:   {_fmt_dt(event.triggered_at)}
{'Emails Sent: ' + str(event.emails_sent_count) if is_reminder else ''}

{event.message}

View your flow meters: {frontend_url}/flowmeter-monitor

—
{site_name} Alarm System
This is an automated notification. To change alarm settings or recipients,
visit {frontend_url}/flowmeter-settings
""".strip()

    try:
        from_email = getattr(django_settings, 'DEFAULT_FROM_EMAIL', 'noreply@localhost')
        send_mail(
            subject=subject,
            message=body,
            from_email=from_email,
            recipient_list=recipients,
            fail_silently=False,
        )
        logger.info(
            f"[alarm] Sent {alarm_label}{reminder_tag} email for {device.dev_eui} "
            f"to {len(recipients)} recipient(s): {', '.join(recipients)}"
        )
    except Exception as exc:
        logger.error(f"[alarm] Failed to send email for {device.dev_eui}: {exc}")


def _send_resolved_email(
    *,
    device: LoRaWANDevice,
    event: FlowMeterAlarmEvent,
    recipients: list[str],
    current_flow_rate_m3h: float,
):
    """Send alarm-resolved notification."""
    if not recipients:
        return

    device_name = _device_display_name(device)
    site_name = getattr(django_settings, 'SITE_NAME', 'Chirongo Cloud')
    frontend_url = getattr(django_settings, 'FRONTEND_URL', 'http://localhost:3000')

    event_labels = {
        FlowMeterAlarmEvent.TYPE_ZERO_FLOW: 'ZERO FLOW',
        FlowMeterAlarmEvent.TYPE_LOW_FLOW: 'LOW FLOW',
        FlowMeterAlarmEvent.TYPE_HIGH_FLOW: 'HIGH FLOW',
    }
    alarm_label = event_labels.get(event.event_type, event.event_type.upper())
    current_l = current_flow_rate_m3h * M3_TO_LITRES

    subject = f"[{site_name}] RESOLVED: {alarm_label} — {device_name}"
    body = f"""
{alarm_label} ALARM RESOLVED
{'=' * 50}

Device:        {device_name}
Alarm Type:    {alarm_label} (RESOLVED)
Current Flow:  {current_l:.1f} L/h
Triggered At:  {_fmt_dt(event.triggered_at)}
Resolved At:   {_fmt_dt(event.resolved_at)}

The flow rate has returned to the normal range.

View your flow meters: {frontend_url}/flowmeter-monitor

—
{site_name} Alarm System
""".strip()

    try:
        from_email = getattr(django_settings, 'DEFAULT_FROM_EMAIL', 'noreply@localhost')
        send_mail(
            subject=subject,
            message=body,
            from_email=from_email,
            recipient_list=recipients,
            fail_silently=False,
        )
        logger.info(f"[alarm] Sent RESOLVED email for {device.dev_eui} to {len(recipients)} recipient(s)")
    except Exception as exc:
        logger.error(f"[alarm] Failed to send resolved email for {device.dev_eui}: {exc}")


def _fmt_dt(dt) -> str:
    """Format datetime for email display (CAT timezone = UTC+2)."""
    if not dt:
        return '-'
    offset_hours = getattr(django_settings, 'TIMEZONE_OFFSET_HOURS', 2)
    local = dt + timedelta(hours=offset_hours)
    return local.strftime('%Y-%m-%d %H:%M CAT')


# ---------------------------------------------------------------------------
# Main alarm check function
# ---------------------------------------------------------------------------

def check_flow_meter_alarm(device: LoRaWANDevice, reading: FlowMeterReading):
    """Check a new flow meter reading against alarm thresholds.

    Called immediately after a FlowMeterReading is created.

    Logic:
    1. Load alarm config for this device
    2. Convert flow rate from m³/h to L/h for comparison
    3. Determine if any alarm condition is met
    4. Create or update alarm events
    5. Auto-resolve alarms that are no longer triggered
    6. Send email notifications (respecting throttle)
    """
    try:
        _check_flow_meter_alarm_inner(device, reading)
    except Exception as exc:
        logger.error(f"[alarm] Unhandled error checking alarm for {device.dev_eui}: {exc}", exc_info=True)


def _check_flow_meter_alarm_inner(device: LoRaWANDevice, reading: FlowMeterReading):
    config = _get_alarm_config(device)

    if not config.get('enabled', True):
        return

    now = timezone.now()
    flow_rate_m3h = reading.flow_rate
    flow_rate_lh = flow_rate_m3h * M3_TO_LITRES

    low_threshold = config['low_flow_threshold']     # L/h
    max_rate = config['max_flow_rate']                # L/h
    reminder_seconds = config['reminder_interval_seconds']
    reminder_delta = timedelta(seconds=max(60, reminder_seconds))

    recipients = None  # lazy-load only when needed

    # -----------------------------------------------------------------------
    # Determine current alarm condition
    # -----------------------------------------------------------------------
    current_alarm_type: Optional[str] = None
    threshold_value_m3h: float = 0.0
    alarm_message: str = ''

    if flow_rate_lh <= 0.0:
        current_alarm_type = FlowMeterAlarmEvent.TYPE_ZERO_FLOW
        threshold_value_m3h = 0.0
        alarm_message = (
            f"Flow rate is ZERO. The pipe may be blocked, the valve closed, "
            f"or the sensor may not be reading correctly."
        )
    elif flow_rate_lh < low_threshold:
        current_alarm_type = FlowMeterAlarmEvent.TYPE_LOW_FLOW
        threshold_value_m3h = low_threshold / M3_TO_LITRES
        alarm_message = (
            f"Flow rate ({flow_rate_lh:.1f} L/h) is below the low flow "
            f"threshold ({low_threshold:.1f} L/h)."
        )
    elif flow_rate_lh > max_rate:
        current_alarm_type = FlowMeterAlarmEvent.TYPE_HIGH_FLOW
        threshold_value_m3h = max_rate / M3_TO_LITRES
        alarm_message = (
            f"Flow rate ({flow_rate_lh:.1f} L/h) exceeds the maximum "
            f"flow rate ({max_rate:.1f} L/h). Check for pipe burst or sensor error."
        )

    # -----------------------------------------------------------------------
    # Auto-resolve any active alarms that no longer apply
    # -----------------------------------------------------------------------
    active_alarms = FlowMeterAlarmEvent.objects.filter(
        device=device, resolved=False
    )

    for active in active_alarms:
        # If this alarm type is no longer triggered, resolve it
        if active.event_type != current_alarm_type:
            active.resolved = True
            active.resolved_at = now
            active.save(update_fields=['resolved', 'resolved_at'])
            logger.info(
                f"[alarm] Auto-resolved {active.event_type} for {device.dev_eui} "
                f"(flow now {flow_rate_lh:.1f} L/h)"
            )
            if recipients is None:
                recipients = _get_recipients(device)
            _send_resolved_email(
                device=device,
                event=active,
                recipients=recipients,
                current_flow_rate_m3h=flow_rate_m3h,
            )

    # -----------------------------------------------------------------------
    # If no alarm condition, we're done
    # -----------------------------------------------------------------------
    if current_alarm_type is None:
        return

    # -----------------------------------------------------------------------
    # Check for existing active alarm of this type
    # -----------------------------------------------------------------------
    existing = FlowMeterAlarmEvent.objects.filter(
        device=device,
        event_type=current_alarm_type,
        resolved=False,
    ).order_by('-triggered_at').first()

    if existing:
        # Alarm already active — check if we need to send a reminder
        if existing.last_email_sent_at:
            since_last = now - existing.last_email_sent_at
            if since_last < reminder_delta:
                # Too soon for a reminder
                return

        # Send reminder
        if recipients is None:
            recipients = _get_recipients(device)

        existing.last_email_sent_at = now
        existing.emails_sent_count += 1
        existing.current_value = flow_rate_m3h
        existing.save(update_fields=['last_email_sent_at', 'emails_sent_count', 'current_value'])

        _send_alarm_email(
            device=device,
            event=existing,
            recipients=recipients,
            is_reminder=True,
        )
        return

    # -----------------------------------------------------------------------
    # Create new alarm event
    # -----------------------------------------------------------------------
    event = FlowMeterAlarmEvent.objects.create(
        device=device,
        event_type=current_alarm_type,
        triggered_at=now,
        current_value=flow_rate_m3h,
        threshold_value=threshold_value_m3h,
        message=alarm_message,
        last_email_sent_at=now,
        emails_sent_count=1,
    )
    logger.warning(
        f"[alarm] NEW {current_alarm_type} alarm for {device.dev_eui}: "
        f"flow={flow_rate_lh:.1f} L/h, threshold={threshold_value_m3h * M3_TO_LITRES:.1f} L/h"
    )

    if recipients is None:
        recipients = _get_recipients(device)

    _send_alarm_email(
        device=device,
        event=event,
        recipients=recipients,
        is_reminder=False,
    )
