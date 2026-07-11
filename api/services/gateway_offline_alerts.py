from __future__ import annotations

import logging
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from api.models import AlarmNotificationRecipient, AlarmEvent, Device, GatewayStatus
from api.models import UserSettings


logger = logging.getLogger(__name__)


def _fmt_dt(dt) -> str:
    """Local timestamp without seconds (e.g. '2026-01-22 14:05')."""
    if not dt:
        return "-"
    return timezone.localtime(dt).strftime('%Y-%m-%d %H:%M')


def _settings_for_recipients(recipients: list[str]) -> UserSettings | None:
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


def _from_email() -> str:
    return (
        getattr(settings, "DEFAULT_FROM_EMAIL", None)
        or getattr(settings, "EMAIL_HOST_USER", None)
        or "noreply@localhost"
    )


def _recipient_emails_for_gateway(gateway_id: str) -> list[str]:
    emails = (
        AlarmNotificationRecipient.objects.filter(
            is_active=True,
            device__is_active=True,
            device__gateway_id=gateway_id,
        )
        .values_list("email", flat=True)
        .distinct()
    )
    return list(emails)


def _device_label_for_gateway(gateway_id: str) -> str:
    device = (
        Device.objects.filter(gateway_id=gateway_id, is_active=True)
        .order_by("id")
        .first()
    )
    if device and device.name:
        return device.name

    # Fallback to user-defined settings if Device is missing/uninitialized.
    try:
        s = UserSettings.objects.select_related('user').order_by('updated_at').last()
        if s:
            name = (s.gateway_names or {}).get(gateway_id)
            if isinstance(name, str) and name.strip():
                return name.strip()
    except Exception:
        pass

    return "Gateway"


def _primary_device_for_gateway(gateway_id: str) -> Device | None:
    return (
        Device.objects.filter(gateway_id=gateway_id, is_active=True)
        .order_by('id')
        .first()
    )


def _ensure_offline_alarm_event(*, gateway_id: str, now: timezone.datetime) -> None:
    """Ensure there's exactly one active (unacknowledged) offline alarm per gateway."""
    device = _primary_device_for_gateway(gateway_id)
    if not device:
        return

    exists = AlarmEvent.objects.filter(
        device=device,
        gateway_id=gateway_id,
        event_type=AlarmEvent.TYPE_GATEWAY_OFFLINE,
        acknowledged=False,
    ).exists()
    if exists:
        return

    AlarmEvent.objects.create(
        device=device,
        gateway_id=gateway_id,
        event_type=AlarmEvent.TYPE_GATEWAY_OFFLINE,
        triggered_at=now,
        current_value=0.0,
        ai_source='SYS',
        acknowledged=False,
    )


def _ack_offline_alarm_events(*, gateway_id: str, now: timezone.datetime) -> None:
    device = _primary_device_for_gateway(gateway_id)
    if not device:
        return
    AlarmEvent.objects.filter(
        device=device,
        gateway_id=gateway_id,
        event_type=AlarmEvent.TYPE_GATEWAY_OFFLINE,
        acknowledged=False,
    ).update(acknowledged=True, acknowledged_at=now)


def _send_gateway_offline_email(*, gateway_id: str, status: GatewayStatus, kind: str) -> None:
    recipients = _recipient_emails_for_gateway(gateway_id)
    if not recipients:
        return

    settings_obj = _settings_for_recipients(recipients)
    label = _device_label_for_gateway(gateway_id)
    if settings_obj:
        try:
            n = (settings_obj.gateway_names or {}).get(gateway_id)
            if isinstance(n, str) and n.strip():
                label = n.strip()
        except Exception:
            pass
    subject = f"Gateway offline: {label}"

    offline_since = status.offline_since
    last_seen = status.last_seen
    msg = "\n".join([
        f"{kind}: gateway offline.",
        f"Gateway: {label}",
        f"Offline since: {_fmt_dt(offline_since)}",
        f"Last seen: {_fmt_dt(last_seen)}",
        f"Now: {_fmt_dt(timezone.now())}",
    ]) + "\n"

    try:
        send_mail(subject, msg, _from_email(), recipients, fail_silently=False)
    except Exception as exc:
        logger.warning("Gateway offline email failed: %s", exc)


def _send_gateway_online_email(*, gateway_id: str, status: GatewayStatus) -> None:
    recipients = _recipient_emails_for_gateway(gateway_id)
    if not recipients:
        return

    settings_obj = _settings_for_recipients(recipients)
    label = _device_label_for_gateway(gateway_id)
    if settings_obj:
        try:
            n = (settings_obj.gateway_names or {}).get(gateway_id)
            if isinstance(n, str) and n.strip():
                label = n.strip()
        except Exception:
            pass
    subject = f"Gateway online: {label}"

    offline_since = status.offline_since
    last_seen = status.last_seen
    now = timezone.now()
    duration_line = "-"
    if offline_since:
        duration_line = str(now - offline_since).split('.')[0]

    msg = "\n".join([
        "INFO: gateway back online.",
        f"Gateway: {label}",
        f"Offline since: {_fmt_dt(offline_since)}",
        f"Offline duration: {duration_line}",
        f"Last seen: {_fmt_dt(last_seen)}",
        f"Now: {_fmt_dt(now)}",
    ]) + "\n"

    try:
        send_mail(subject, msg, _from_email(), recipients, fail_silently=False)
    except Exception as exc:
        logger.warning("Gateway online email failed: %s", exc)


@transaction.atomic
def mark_gateway_offline(gateway_id: str, *, offline_at: timezone.datetime | None = None) -> None:
    """Mark gateway offline and send the one-time offline email if not yet sent."""
    now = timezone.now()
    offline_at = offline_at or now

    status, _ = GatewayStatus.objects.select_for_update().get_or_create(
        gateway_id=gateway_id,
        defaults={
            "last_seen": offline_at,
            "message_count": 0,
            "is_online": False,
            "offline_since": offline_at,
        },
    )

    if status.is_online:
        status.is_online = False

    if status.offline_since is None:
        status.offline_since = offline_at

    # One-time email per offline period
    if status.offline_first_alert_sent_at is None:
        _send_gateway_offline_email(gateway_id=gateway_id, status=status, kind="CRITICAL")
        status.offline_first_alert_sent_at = now

    _ensure_offline_alarm_event(gateway_id=gateway_id, now=now)

    status.save(
        update_fields=[
            "is_online",
            "offline_since",
            "offline_first_alert_sent_at",
        ]
    )


@transaction.atomic
def mark_gateway_online(gateway_id: str) -> None:
    """Mark gateway online and clear offline alert state."""
    now = timezone.now()
    status, _ = GatewayStatus.objects.select_for_update().get_or_create(
        gateway_id=gateway_id,
        defaults={"last_seen": now, "message_count": 0, "is_online": True},
    )

    was_offline = (not status.is_online) or (status.offline_since is not None)

    # If we are recovering from an offline period, send a single "back online" email.
    if was_offline:
        _send_gateway_online_email(gateway_id=gateway_id, status=status)

    status.is_online = True
    status.offline_since = None
    status.offline_first_alert_sent_at = None
    status.offline_last_hourly_alert_sent_at = None
    status.last_seen = now
    status.save(
        update_fields=[
            "is_online",
            "offline_since",
            "offline_first_alert_sent_at",
            "offline_last_hourly_alert_sent_at",
            "last_seen",
        ]
    )

    _ack_offline_alarm_events(gateway_id=gateway_id, now=now)


@transaction.atomic
def send_hourly_offline_reminders(now: timezone.datetime | None = None) -> int:
    """Send hourly reminder emails for gateways that have been offline >= 1 hour.

    Returns number of reminder emails attempted.
    """
    now = now or timezone.now()
    sent = 0

    one_hour = timedelta(hours=1)

    qs = GatewayStatus.objects.select_for_update().filter(is_online=False)
    for status in qs:
        _ensure_offline_alarm_event(gateway_id=status.gateway_id, now=now)

        if status.offline_since is None:
            # Fall back: if we don't know, assume last_seen is best approximation
            status.offline_since = status.last_seen or now

        if now - status.offline_since < one_hour:
            continue

        last_hourly = status.offline_last_hourly_alert_sent_at
        if last_hourly is not None and now - last_hourly < one_hour:
            continue

        _send_gateway_offline_email(gateway_id=status.gateway_id, status=status, kind="WARNING")
        status.offline_last_hourly_alert_sent_at = now
        status.save(update_fields=["offline_since", "offline_last_hourly_alert_sent_at"])
        sent += 1

    return sent


@transaction.atomic
def mark_stale_gateways_offline(
    *,
    offline_after_seconds: int = 3600,
    now: timezone.datetime | None = None,
) -> int:
    """If a gateway hasn't been seen recently, mark it offline and send first alert.

    Returns count of gateways transitioned to offline.
    """
    now = now or timezone.now()
    cutoff = now - timedelta(seconds=int(offline_after_seconds))

    transitioned = 0
    qs = GatewayStatus.objects.select_for_update().filter(is_online=True, last_seen__lt=cutoff)
    for status in qs:
        status.is_online = False
        if status.offline_since is None:
            status.offline_since = status.last_seen

        if status.offline_first_alert_sent_at is None:
            _send_gateway_offline_email(gateway_id=status.gateway_id, status=status, kind="CRITICAL")
            status.offline_first_alert_sent_at = now

        _ensure_offline_alarm_event(gateway_id=status.gateway_id, now=now)

        status.save(
            update_fields=[
                "is_online",
                "offline_since",
                "offline_first_alert_sent_at",
            ]
        )
        transitioned += 1

    return transitioned
