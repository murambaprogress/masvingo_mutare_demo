from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Dict, Iterable

import logging

from django.db import transaction
from django.core.mail import send_mail
from django.utils import timezone

from django.conf import settings

from api.models import (
    AlarmConfig,
    AlarmEvent,
    AiReading,
    Device,
    AlarmNotificationRecipient,
    UserSettings,
)


logger = logging.getLogger(__name__)


def _fmt_dt(dt) -> str:
    """Local timestamp without seconds (e.g. '2026-01-22 14:05')."""
    if not dt:
        return "-"
    return timezone.localtime(dt).strftime('%Y-%m-%d %H:%M')


def _settings_for_recipients(recipients: Iterable[str]) -> UserSettings | None:
    """Best-effort mapping from recipient emails to the configuring user's settings."""
    emails = [e.strip().lower() for e in (recipients or []) if isinstance(e, str) and e.strip()]
    if emails:
        s = (
            UserSettings.objects.select_related('user')
            .filter(user__email__in=emails)
            .order_by('updated_at')
            .last()
        )
        if s:
            return s
    return UserSettings.objects.select_related('user').order_by('updated_at').last()


def _gateway_label(device: Device, *, recipients: Iterable[str]) -> str:
    """Prefer user-defined gateway name (settings) then Device.name."""
    settings_obj = _settings_for_recipients(recipients)
    gateway_id = getattr(device, 'gateway_id', None)
    if settings_obj and gateway_id:
        try:
            name = (settings_obj.gateway_names or {}).get(gateway_id)
            if isinstance(name, str) and name.strip():
                return name.strip()
        except Exception:
            pass
    return (getattr(device, 'name', None) or '').strip() or (gateway_id or 'Device')


def _default_sensor_label(ai_source: str) -> str:
    src = (ai_source or '').upper()
    if src == 'AI1':
        return 'Tank 1'
    if src == 'AI2':
        return 'Tank 2'
    if src == 'AI3':
        return 'Tank 3'
    return 'Sensor'


def _sensor_label(*, gateway_id: str, ai_source: str, recipients: Iterable[str]) -> str:
    settings_obj = _settings_for_recipients(recipients)
    key = f"{gateway_id}_{(ai_source or '').upper()}"
    if settings_obj:
        try:
            name = (settings_obj.sensor_names or {}).get(key)
            if isinstance(name, str) and name.strip():
                return name.strip()
        except Exception:
            pass
    return _default_sensor_label(ai_source)


def _fill_percent(device: Device, ai_source: str, *, level_m: float) -> str:
    """Return fill percentage string like '54%' based on tank height for the AI channel."""
    try:
        height = float(_tank_height_for_ai(device, ai_source) or 0.0)
        if height <= 0:
            return "-"
        pct = (float(level_m) / height) * 100.0
        pct = max(0.0, min(100.0, pct))
        return f"{pct:.0f}%"
    except Exception:
        return "-"


def _reminder_interval_for(device: Device, ai_source: str) -> timezone.timedelta:
    src = (ai_source or '').upper()
    if src == 'AI2':
        seconds_raw = getattr(device, 'ai2_alarm_reminder_interval_seconds', None)
    elif src == 'AI3':
        seconds_raw = getattr(device, 'ai3_alarm_reminder_interval_seconds', None)
    else:
        seconds_raw = getattr(device, 'ai1_alarm_reminder_interval_seconds', None)

    if seconds_raw is None:
        seconds_raw = getattr(settings, 'ALARM_REMINDER_INTERVAL_SECONDS', 3600) or 3600

    try:
        seconds = int(seconds_raw)
    except (TypeError, ValueError):
        seconds = 3600
    if seconds <= 0:
        seconds = 3600
    return timezone.timedelta(seconds=seconds)


@dataclass(frozen=True)
class AlarmStates:
    invert_level: str
    full_supply: str


def _get_ai_value(reading: AiReading, ai_source: str) -> Optional[float]:
    ai_source = (ai_source or '').upper()
    if ai_source == 'AI1':
        return reading.ai1
    if ai_source == 'AI2':
        return reading.ai2
    if ai_source == 'AI3':
        return reading.ai3
    return None


def _tank_height_for_ai(device: Device, ai_source: str) -> float:
    src = (ai_source or '').upper()
    if src == 'AI2':
        return float(getattr(device, 'ai2_tank_height', 10.0) or 10.0)
    if src == 'AI3':
        return float(getattr(device, 'ai3_tank_height', 10.0) or 10.0)
    return float(getattr(device, 'ai1_tank_height', 10.0) or 10.0)


def _ma_to_level_meters(ma_value: float, tank_height: float) -> float:
    """Convert 4–20mA to water level (meters) using HR2000 distance mode."""
    clamped = max(4.0, min(20.0, float(ma_value)))
    distance = ((clamped - 4.0) / 16.0) * float(tank_height)
    level = float(tank_height) - distance
    if level < 0.0:
        return 0.0
    if level > float(tank_height):
        return float(tank_height)
    return level


def _is_valid_ma(ma_value: Optional[float]) -> bool:
    if ma_value is None:
        return False
    try:
        return float(ma_value) >= 4.0
    except (TypeError, ValueError):
        return False


def _warning_margin_meters(tank_height: float) -> float:
    """How close to a threshold we start warning."""
    base = float(getattr(settings, 'ALARM_WARNING_MARGIN_METERS', 0.25) or 0.25)
    ratio = float(getattr(settings, 'ALARM_WARNING_MARGIN_RATIO', 0.05) or 0.05)
    return max(base, float(tank_height) * ratio)


def _thresholds_for_ai(device: Device, ai_source: str) -> tuple[Optional[float], Optional[float]]:
    """Return (invert_level, full_supply) for a given AI channel from Device fields."""
    src = (ai_source or '').upper()
    if src == 'AI2':
        return (
            getattr(device, 'ai2_invert_level_alarm', None),
            getattr(device, 'ai2_full_supply_alarm', None),
        )
    if src == 'AI3':
        return (
            getattr(device, 'ai3_invert_level_alarm', None),
            getattr(device, 'ai3_full_supply_alarm', None),
        )
    return (
        getattr(device, 'ai1_invert_level_alarm', None),
        getattr(device, 'ai1_full_supply_alarm', None),
    )


def _clamp_thresholds(
    *,
    invert_level: Optional[float],
    full_supply: Optional[float],
    tank_height: float,
) -> tuple[Optional[float], Optional[float]]:
    """Clamp thresholds to the physical tank range [0, tank_height]."""
    h = float(tank_height)
    inv = None if invert_level is None else max(0.0, min(h, float(invert_level)))
    full = None if full_supply is None else max(0.0, min(h, float(full_supply)))
    return inv, full


def _has_active_unacked_event(device: Device, *, ai_source: str, event_type: str) -> bool:
    return AlarmEvent.objects.filter(
        device=device,
        ai_source=(ai_source or '').upper(),
        event_type=event_type,
        acknowledged=False,
    ).exists()


def _get_active_unacked_event(device: Device, *, ai_source: str, event_type: str) -> Optional[AlarmEvent]:
    return (
        AlarmEvent.objects.filter(
            device=device,
            ai_source=(ai_source or '').upper(),
            event_type=event_type,
            acknowledged=False,
        )
        .order_by('-triggered_at')
        .first()
    )


def _auto_ack_if_present(device: Device, *, ai_source: str, event_type: str) -> None:
    event = _get_active_unacked_event(device, ai_source=ai_source, event_type=event_type)
    if not event:
        return
    now = timezone.now()
    event.acknowledged = True
    event.acknowledged_at = now
    event.save(update_fields=['acknowledged', 'acknowledged_at'])


def _has_any_device_thresholds(device: Device) -> bool:
    for field in (
        'ai1_invert_level_alarm', 'ai1_full_supply_alarm',
        'ai2_invert_level_alarm', 'ai2_full_supply_alarm',
        'ai3_invert_level_alarm', 'ai3_full_supply_alarm',
    ):
        if getattr(device, field, None) is not None:
            return True
    return False


def _active_recipient_emails(device: Device) -> list[str]:
    return list(
        AlarmNotificationRecipient.objects.filter(device=device, is_active=True)
        .values_list('email', flat=True)
    )


def _send_alarm_email(device: Device, config: AlarmConfig, event: AlarmEvent, *, level_m: float) -> None:
    recipients = _active_recipient_emails(device)
    if not recipients:
        return

    device_label = _gateway_label(device, recipients=recipients)
    sensor_label = _sensor_label(gateway_id=event.gateway_id, ai_source=event.ai_source, recipients=recipients)

    kind = 'LOW (Invert Level)' if event.event_type == AlarmEvent.TYPE_INVERT else 'HIGH (Full Supply)'
    subject = f"CRITICAL alarm: {device_label} - {sensor_label} ({kind})"

    threshold = None
    if event.event_type == AlarmEvent.TYPE_INVERT:
        threshold = config.invert_level
    elif event.event_type == AlarmEvent.TYPE_FULL:
        threshold = config.full_supply

    msg_lines = [
        "CRITICAL alarm triggered.",
        f"Gateway: {device_label}",
        f"Sensor: {sensor_label}",
        f"Level: {level_m:.2f} m ({_fill_percent(device, event.ai_source, level_m=level_m)})",
    ]
    if threshold is not None:
        msg_lines.append(f"Threshold: {float(threshold):.2f} m")
    msg_lines.extend([
        f"Time: {_fmt_dt(event.triggered_at)}",
    ])
    msg = "\n".join(msg_lines) + "\n"

    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', None) or getattr(settings, 'EMAIL_HOST_USER', None) or 'noreply@localhost'
    try:
        send_mail(subject, msg, from_email, recipients, fail_silently=False)
    except Exception as exc:
        # Alarm creation should not be blocked by email errors
        logger.warning("Alarm email failed: %s", exc)


def _send_alarm_reminder_email(device: Device, config: AlarmConfig, event: AlarmEvent, *, level_m: float) -> None:
    recipients = _active_recipient_emails(device)
    if not recipients:
        return

    device_label = _gateway_label(device, recipients=recipients)
    sensor_label = _sensor_label(gateway_id=event.gateway_id, ai_source=event.ai_source, recipients=recipients)

    kind = 'LOW (Invert Level)' if event.event_type == AlarmEvent.TYPE_INVERT else 'HIGH (Full Supply)'
    subject = f"Alarm reminder: {device_label} - {sensor_label} ({kind})"

    threshold = None
    if event.event_type == AlarmEvent.TYPE_INVERT:
        threshold = config.invert_level
    elif event.event_type == AlarmEvent.TYPE_FULL:
        threshold = config.full_supply

    now = timezone.now()
    msg_lines = [
        "CRITICAL alarm still active.",
        f"Gateway: {device_label}",
        f"Sensor: {sensor_label}",
        f"Level: {level_m:.2f} m ({_fill_percent(device, event.ai_source, level_m=level_m)})",
    ]
    if threshold is not None:
        msg_lines.append(f"Threshold: {float(threshold):.2f} m")
    msg_lines.extend([
        f"First seen: {_fmt_dt(event.triggered_at)}",
        f"Now: {_fmt_dt(now)}",
    ])
    msg = "\n".join(msg_lines) + "\n"

    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', None) or getattr(settings, 'EMAIL_HOST_USER', None) or 'noreply@localhost'
    try:
        send_mail(subject, msg, from_email, recipients, fail_silently=False)
    except Exception as exc:
        logger.warning("Alarm reminder email failed: %s", exc)


def _send_warning_email(
    device: Device,
    *,
    kind: str,
    gateway_id: str,
    ai_source: str,
    level_m: float,
    threshold_m: float,
    margin_m: float,
) -> None:
    recipients = _active_recipient_emails(device)
    if not recipients:
        return

    device_label = _gateway_label(device, recipients=recipients)
    sensor_label = _sensor_label(gateway_id=gateway_id, ai_source=ai_source, recipients=recipients)

    subject = f"Warning: {device_label} - {sensor_label} nearing {kind}"
    msg = "\n".join([
        "Warning: nearing threshold.",
        f"Gateway: {device_label}",
        f"Sensor: {sensor_label}",
        f"Level: {level_m:.2f} m ({_fill_percent(device, ai_source, level_m=level_m)})",
        f"Threshold: {float(threshold_m):.2f} m",
        f"Time: {_fmt_dt(timezone.now())}",
    ]) + "\n"

    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', None) or getattr(settings, 'EMAIL_HOST_USER', None) or 'noreply@localhost'
    try:
        send_mail(subject, msg, from_email, recipients, fail_silently=False)
    except Exception as exc:
        logger.warning("Warning email failed: %s", exc)


@transaction.atomic
def evaluate_alarms_for_reading(device: Optional[Device], reading: AiReading) -> Dict[str, str]:
    """Evaluate alarm rules for a reading, create events/emails on threshold crossings, and return status flags."""
    if not device:
        return {"invert_level": "OK", "full_supply": "OK"}

    # Preferred path: per-AI thresholds stored on the Device (synced from RadarSensor settings).
    if _has_any_device_thresholds(device):
        prev = (
            AiReading.objects.filter(device=device)
            .exclude(pk=reading.pk)
            .order_by('-received_at')
            .first()
        )

        any_invert_triggered = False
        any_full_triggered = False

        for ai_source in ('AI1', 'AI2', 'AI3'):
            current_ma = _get_ai_value(reading, ai_source)
            if not _is_valid_ma(current_ma):
                continue

            tank_height = _tank_height_for_ai(device, ai_source)
            current_level = _ma_to_level_meters(float(current_ma), tank_height)
            margin = _warning_margin_meters(tank_height)

            invert_level, full_supply = _thresholds_for_ai(device, ai_source)
            invert_level, full_supply = _clamp_thresholds(
                invert_level=invert_level,
                full_supply=full_supply,
                tank_height=tank_height,
            )

            invert_triggered = invert_level is not None and current_level <= float(invert_level)
            full_triggered = full_supply is not None and current_level >= float(full_supply)

            # Stop reminders when back in safe zone (also allows a future crossing to create a new event)
            if not invert_triggered:
                _auto_ack_if_present(device, ai_source=ai_source, event_type=AlarmEvent.TYPE_INVERT)
            if not full_triggered:
                _auto_ack_if_present(device, ai_source=ai_source, event_type=AlarmEvent.TYPE_FULL)

            invert_warning = (
                invert_level is not None
                and not invert_triggered
                and float(invert_level) < float(current_level) <= float(invert_level) + margin
            )
            full_warning = (
                full_supply is not None
                and not full_triggered
                and float(full_supply) - margin <= float(current_level) < float(full_supply)
            )

            prev_ma = _get_ai_value(prev, ai_source) if prev else None
            prev_level = _ma_to_level_meters(float(prev_ma), tank_height) if _is_valid_ma(prev_ma) else None
            prev_invert = invert_level is not None and prev_level is not None and prev_level <= float(invert_level)
            prev_full = full_supply is not None and prev_level is not None and prev_level >= float(full_supply)

            prev_invert_warning = (
                invert_level is not None
                and prev_level is not None
                and float(invert_level) < float(prev_level) <= float(invert_level) + margin
            )
            prev_full_warning = (
                full_supply is not None
                and prev_level is not None
                and float(full_supply) - margin <= float(prev_level) < float(full_supply)
            )

            if invert_warning and not prev_invert_warning:
                _send_warning_email(
                    device,
                    kind='LOW (Invert Level)',
                    gateway_id=reading.gateway_id,
                    ai_source=ai_source,
                    level_m=float(current_level),
                    threshold_m=float(invert_level),
                    margin_m=float(margin),
                )

            if full_warning and not prev_full_warning:
                _send_warning_email(
                    device,
                    kind='HIGH (Full Supply)',
                    gateway_id=reading.gateway_id,
                    ai_source=ai_source,
                    level_m=float(current_level),
                    threshold_m=float(full_supply),
                    margin_m=float(margin),
                )

            active_invert_event = _get_active_unacked_event(device, ai_source=ai_source, event_type=AlarmEvent.TYPE_INVERT)

            # Create an alarm event once per triggered period (until auto-acked or user-acked),
            # even if we didn't observe the exact crossing sample.
            if invert_triggered and (not prev_invert or active_invert_event is None):
                event = AlarmEvent.objects.create(
                    device=device,
                    gateway_id=reading.gateway_id,
                    event_type=AlarmEvent.TYPE_INVERT,
                    triggered_at=timezone.now(),
                    current_value=float(current_level),
                    ai_source=ai_source,
                )
                # Use a lightweight faux-config for email rendering
                faux = AlarmConfig(device=device, enabled=True, ai_source=ai_source, invert_level=invert_level, full_supply=full_supply)
                _send_alarm_email(device, faux, event, level_m=float(current_level))
                event.last_email_sent_at = timezone.now()
                event.save(update_fields=['last_email_sent_at'])
                active_invert_event = event

            # Reminder while still triggered (configurable interval)
            if invert_triggered and active_invert_event is not None:
                last = active_invert_event.last_email_sent_at
                if last is None or timezone.now() - last >= _reminder_interval_for(device, ai_source):
                    faux = AlarmConfig(device=device, enabled=True, ai_source=ai_source, invert_level=invert_level, full_supply=full_supply)
                    _send_alarm_reminder_email(device, faux, active_invert_event, level_m=float(current_level))
                    active_invert_event.last_email_sent_at = timezone.now()
                    active_invert_event.save(update_fields=['last_email_sent_at'])

            active_full_event = _get_active_unacked_event(device, ai_source=ai_source, event_type=AlarmEvent.TYPE_FULL)

            if full_triggered and (not prev_full or active_full_event is None):
                event = AlarmEvent.objects.create(
                    device=device,
                    gateway_id=reading.gateway_id,
                    event_type=AlarmEvent.TYPE_FULL,
                    triggered_at=timezone.now(),
                    current_value=float(current_level),
                    ai_source=ai_source,
                )
                faux = AlarmConfig(device=device, enabled=True, ai_source=ai_source, invert_level=invert_level, full_supply=full_supply)
                _send_alarm_email(device, faux, event, level_m=float(current_level))
                event.last_email_sent_at = timezone.now()
                event.save(update_fields=['last_email_sent_at'])
                active_full_event = event

            if full_triggered and active_full_event is not None:
                last = active_full_event.last_email_sent_at
                if last is None or timezone.now() - last >= _reminder_interval_for(device, ai_source):
                    faux = AlarmConfig(device=device, enabled=True, ai_source=ai_source, invert_level=invert_level, full_supply=full_supply)
                    _send_alarm_reminder_email(device, faux, active_full_event, level_m=float(current_level))
                    active_full_event.last_email_sent_at = timezone.now()
                    active_full_event.save(update_fields=['last_email_sent_at'])

            any_invert_triggered = any_invert_triggered or invert_triggered
            any_full_triggered = any_full_triggered or full_triggered

        return {
            'invert_level': 'TRIGGERED' if any_invert_triggered else 'OK',
            'full_supply': 'TRIGGERED' if any_full_triggered else 'OK',
        }

    try:
        config = AlarmConfig.objects.select_for_update().get(device=device)
    except AlarmConfig.DoesNotExist:
        return {"invert_level": "OK", "full_supply": "OK"}

    if not config.enabled:
        return {"invert_level": "OK", "full_supply": "OK"}

    current_ma = _get_ai_value(reading, config.ai_source)
    if not _is_valid_ma(current_ma):
        return {"invert_level": "OK", "full_supply": "OK"}

    tank_height = _tank_height_for_ai(device, config.ai_source)
    current_level = _ma_to_level_meters(float(current_ma), tank_height)

    inv_thr, full_thr = _clamp_thresholds(
        invert_level=config.invert_level,
        full_supply=config.full_supply,
        tank_height=tank_height,
    )

    margin = _warning_margin_meters(tank_height)

    # Determine current status
    invert_triggered = inv_thr is not None and current_level <= float(inv_thr)
    full_triggered = full_thr is not None and current_level >= float(full_thr)

    if not invert_triggered:
        _auto_ack_if_present(device, ai_source=config.ai_source, event_type=AlarmEvent.TYPE_INVERT)
    if not full_triggered:
        _auto_ack_if_present(device, ai_source=config.ai_source, event_type=AlarmEvent.TYPE_FULL)

    invert_warning = (
        inv_thr is not None
        and not invert_triggered
        and float(inv_thr) < float(current_level) <= float(inv_thr) + margin
    )
    full_warning = (
        full_thr is not None
        and not full_triggered
        and float(full_thr) - margin <= float(current_level) < float(full_thr)
    )

    # Threshold crossing logic (create event only when going from OK -> TRIGGERED)
    prev = (
        AiReading.objects.filter(device=device)
        .exclude(pk=reading.pk)
        .order_by('-received_at')
        .first()
    )
    prev_ma = _get_ai_value(prev, config.ai_source) if prev else None
    prev_level = _ma_to_level_meters(float(prev_ma), tank_height) if _is_valid_ma(prev_ma) else None
    prev_invert = inv_thr is not None and prev_level is not None and prev_level <= float(inv_thr)
    prev_full = full_thr is not None and prev_level is not None and prev_level >= float(full_thr)

    prev_invert_warning = (
        inv_thr is not None
        and prev_level is not None
        and float(inv_thr) < float(prev_level) <= float(inv_thr) + margin
    )
    prev_full_warning = (
        full_thr is not None
        and prev_level is not None
        and float(full_thr) - margin <= float(prev_level) < float(full_thr)
    )

    # Warning emails (send once when entering warning zone)
    if invert_warning and not prev_invert_warning:
        _send_warning_email(
            device,
            kind='LOW (Invert Level)',
            gateway_id=reading.gateway_id,
            ai_source=config.ai_source,
            level_m=float(current_level),
            threshold_m=float(inv_thr),
            margin_m=float(margin),
        )

    if full_warning and not prev_full_warning:
        _send_warning_email(
            device,
            kind='HIGH (Full Supply)',
            gateway_id=reading.gateway_id,
            ai_source=config.ai_source,
            level_m=float(current_level),
            threshold_m=float(full_thr),
            margin_m=float(margin),
        )

    active_invert_event = _get_active_unacked_event(device, ai_source=config.ai_source, event_type=AlarmEvent.TYPE_INVERT)
    if invert_triggered and (not prev_invert or active_invert_event is None):
        event = AlarmEvent.objects.create(
            device=device,
            gateway_id=reading.gateway_id,
            event_type=AlarmEvent.TYPE_INVERT,
            triggered_at=timezone.now(),
            current_value=float(current_level),
            ai_source=config.ai_source,
        )
        faux = AlarmConfig(device=device, enabled=True, ai_source=config.ai_source, invert_level=inv_thr, full_supply=full_thr)
        _send_alarm_email(device, faux, event, level_m=float(current_level))
        event.last_email_sent_at = timezone.now()
        event.save(update_fields=['last_email_sent_at'])
        active_invert_event = event

    if invert_triggered and active_invert_event is not None:
        last = active_invert_event.last_email_sent_at
        if last is None or timezone.now() - last >= _reminder_interval_for(device, config.ai_source):
            faux = AlarmConfig(device=device, enabled=True, ai_source=config.ai_source, invert_level=inv_thr, full_supply=full_thr)
            _send_alarm_reminder_email(device, faux, active_invert_event, level_m=float(current_level))
            active_invert_event.last_email_sent_at = timezone.now()
            active_invert_event.save(update_fields=['last_email_sent_at'])

    active_full_event = _get_active_unacked_event(device, ai_source=config.ai_source, event_type=AlarmEvent.TYPE_FULL)
    if full_triggered and (not prev_full or active_full_event is None):
        event = AlarmEvent.objects.create(
            device=device,
            gateway_id=reading.gateway_id,
            event_type=AlarmEvent.TYPE_FULL,
            triggered_at=timezone.now(),
            current_value=float(current_level),
            ai_source=config.ai_source,
        )
        faux = AlarmConfig(device=device, enabled=True, ai_source=config.ai_source, invert_level=inv_thr, full_supply=full_thr)
        _send_alarm_email(device, faux, event, level_m=float(current_level))
        event.last_email_sent_at = timezone.now()
        event.save(update_fields=['last_email_sent_at'])
        active_full_event = event

    if full_triggered and active_full_event is not None:
        last = active_full_event.last_email_sent_at
        if last is None or timezone.now() - last >= _reminder_interval_for(device, config.ai_source):
            faux = AlarmConfig(device=device, enabled=True, ai_source=config.ai_source, invert_level=inv_thr, full_supply=full_thr)
            _send_alarm_reminder_email(device, faux, active_full_event, level_m=float(current_level))
            active_full_event.last_email_sent_at = timezone.now()
            active_full_event.save(update_fields=['last_email_sent_at'])

    return {
        "invert_level": "TRIGGERED" if invert_triggered else "OK",
        "full_supply": "TRIGGERED" if full_triggered else "OK",
    }
