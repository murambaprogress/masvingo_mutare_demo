"""DRF Views for HydroCloud API."""

from datetime import timedelta, datetime, time

from django.db import connection
from django.db.models import Sum, Count, Q
from django.db.models import OuterRef, Subquery
from django.db.models.functions import Length, TruncDate, TruncHour
from django.utils import timezone
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from django.core.mail import send_mail
from django.core.validators import EmailValidator
from django.core.exceptions import ValidationError
from django.template.loader import render_to_string
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from django.conf import settings as django_settings

from .models import (
    GatewayMessage,
    AnalogueReading,
    GatewayStatus,
    Device,
    AiReading,
    AlarmConfig,
    AlarmEvent,
    AlarmNotificationRecipient,
    UserSettings,
    UserProfile,
    UserDeviceSession,
    CalibratedReading,
)
from .serializers import (
    GatewayMessageSerializer, 
    AnalogueReadingSerializer,
    GatewayStatusSerializer,
    DeviceSerializer,
    AiReadingSerializer,
    AlarmConfigSerializer,
    AlarmEventSerializer,
    AlarmNotificationRecipientSerializer,
    MeSerializer,
    CalibratedReadingSerializer,
)

from api.services.alarms import evaluate_alarms_for_reading


class StandardPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 500


def _device_queryset_with_status():
    status_qs = GatewayStatus.objects.filter(gateway_id=OuterRef('gateway_id'))
    return Device.objects.all().annotate(
        last_seen=Subquery(status_qs.values('last_seen')[:1]),
        is_online=Subquery(status_qs.values('is_online')[:1]),
    )


@api_view(['GET', 'PATCH'])
def me(request):
    if request.method == 'GET':
        serializer = MeSerializer(request.user)
        data = serializer.data
        
        # Ensure profile exists, if not create empty values
        try:
            profile = request.user.profile
        except UserProfile.DoesNotExist:
            data.update({
                'entity_name': '',
                'contact': '',
                'location': '',
                'representative': '',
                'address': '',
            })
        return Response(data)

    serializer = MeSerializer(instance=request.user, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(['POST'])
def change_password(request):
    old_password = request.data.get('old_password')
    new_password = request.data.get('new_password')

    if not old_password or not new_password:
        return Response(
            {'detail': 'old_password and new_password are required'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not request.user.check_password(old_password):
        return Response({'detail': 'old_password is incorrect'}, status=status.HTTP_400_BAD_REQUEST)

    request.user.set_password(new_password)
    request.user.save(update_fields=['password'])

    # Clear must_change_password flag
    try:
        profile = request.user.profile
        if profile.must_change_password:
            profile.must_change_password = False
            profile.save(update_fields=['must_change_password'])
    except UserProfile.DoesNotExist:
        pass

    # Rotate token: for viewer accounts rotate the device session token;
    # for regular/admin users rotate the standard DRF Token.
    is_viewer = False
    try:
        is_viewer = request.user.profile.is_viewer
    except UserProfile.DoesNotExist:
        pass

    if is_viewer and isinstance(request.auth, UserDeviceSession):
        old_session = request.auth
        device_info = old_session.device_info
        ip_address = old_session.ip_address
        old_session.delete()
        new_session = UserDeviceSession.objects.create(
            user=request.user,
            token=__import__('secrets').token_hex(32),
            device_info=device_info,
            ip_address=ip_address,
        )
        new_token_key = new_session.token
    else:
        Token.objects.filter(user=request.user).delete()
        new_token_key = Token.objects.create(user=request.user).key

    return Response({
        'detail': 'Password updated',
        'token': new_token_key,
        'must_change_password': False,
    })


@api_view(['GET'])
def device_sessions(request):
    """
    GET /api/account/device-sessions
    Returns active device sessions for the current viewer user.
    """
    try:
        is_viewer = request.user.profile.is_viewer
    except UserProfile.DoesNotExist:
        is_viewer = False

    if not is_viewer:
        return Response({'count': 0, 'max': 0, 'sessions': []})

    sessions = UserDeviceSession.objects.filter(user=request.user).order_by('-last_active')
    data = [
        {
            'id': s.id,
            'device_info': s.device_info,
            'ip_address': s.ip_address,
            'created_at': s.created_at,
            'last_active': s.last_active,
            'is_current': isinstance(request.auth, UserDeviceSession) and request.auth.pk == s.pk,
        }
        for s in sessions
    ]
    return Response({
        'count': len(data),
        'max': UserDeviceSession.MAX_DEVICES,
        'sessions': data,
    })


# ==================== AUTH ENDPOINTS ====================

@api_view(['POST'])
@permission_classes([AllowAny])
def register(request):
    """
    Register a new user with email verification.
    Required fields: email, password, entity_name, contact, location, representative, address
    
    NOTE: Self-registration is disabled when ALLOW_SELF_REGISTRATION=False.
    Users must be created by an admin.
    """
    # Check if self-registration is allowed
    if not getattr(django_settings, 'ALLOW_SELF_REGISTRATION', False):
        return Response(
            {'error': 'Self-registration is disabled. Please contact an administrator to create your account.'},
            status=status.HTTP_403_FORBIDDEN
        )

    # Extract fields
    email = request.data.get('email', '').strip().lower()
    password = request.data.get('password', '')
    entity_name = request.data.get('entity_name', '').strip()
    contact = request.data.get('contact', '').strip()
    location = request.data.get('location', '').strip()
    representative = request.data.get('representative', '').strip()
    address = request.data.get('address', '').strip()
    project = request.data.get('project', 'masvingo').strip().lower()
    
    # Validate required fields
    errors = {}
    if not email:
        errors['email'] = 'Email is required'
    if not password:
        errors['password'] = 'Password is required'
    elif len(password) < 8:
        errors['password'] = 'Password must be at least 8 characters'
    if not entity_name:
        errors['entity_name'] = 'Entity name is required'
    if not contact:
        errors['contact'] = 'Contact is required'
    if not location:
        errors['location'] = 'Location is required'
    if not representative:
        errors['representative'] = 'Representative name is required'
    if not address:
        errors['address'] = 'Address is required'
    
    if errors:
        return Response({'errors': errors}, status=status.HTTP_400_BAD_REQUEST)
    
    # Check if email already exists
    if User.objects.filter(email=email).exists():
        return Response(
            {'errors': {'email': 'An account with this email already exists'}},


            status=status.HTTP_400_BAD_REQUEST
        )
    
    # Check if username (email) already exists
    if User.objects.filter(username=email).exists():
        return Response(
            {'errors': {'email': 'An account with this email already exists'}},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    try:
        # Create user (use email as username)
        user = User.objects.create_user(
            username=email,
            email=email,
            password=password,
            first_name=representative.split()[0] if representative else '',
            last_name=' '.join(representative.split()[1:]) if len(representative.split()) > 1 else '',
            is_active=False,  # Inactive until email verified
        )
        

        # Create profile
        profile = UserProfile.objects.create(
            user=user,
            entity_name=entity_name,
            contact=contact,
            location=location,
            representative=representative,
            address=address,
            project=project if project in ('masvingo', 'mutare') else 'masvingo',
        )
        
        # Generate verification code
        code = profile.generate_verification_code()
        
        # Send verification email
        try:
            send_mail(
                subject=f'[Chirongo Cloud] Verify Your Email - Code: {code}',
                message=f'''Hello {representative},

Welcome to Chirongo Cloud!

Your verification code is: {code}

This code will expire in 24 hours.

If you did not create an account, please ignore this email.

Best regards,
Chirongo Cloud Team
''',
                from_email=django_settings.DEFAULT_FROM_EMAIL,
                recipient_list=[email],
                fail_silently=False,
            )
        except Exception as e:
            # Log error but don't fail registration
            print(f"Failed to send verification email: {e}")
        
        return Response({
            'message': 'Registration successful! Please check your email for the verification code.',
            'email': email,
            'requires_verification': True,
        }, status=status.HTTP_201_CREATED)
        
    except Exception as e:
        return Response(
            {'errors': {'general': str(e)}},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(['POST'])
@permission_classes([AllowAny])
def verify_email(request):
    """Verify email with the 6-digit code."""
    email = request.data.get('email', '').strip().lower()
    code = request.data.get('code', '').strip()
    
    if not email or not code:
        return Response(
            {'error': 'Email and verification code are required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    try:
        user = User.objects.get(email=email)
        profile = user.profile
    except User.DoesNotExist:
        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
    except UserProfile.DoesNotExist:
        return Response({'error': 'User profile not found'}, status=status.HTTP_404_NOT_FOUND)
    
    success, message = profile.verify_code(code)
    
    if success:
        # Activate user
        user.is_active = True
        user.save(update_fields=['is_active'])
        
        # Create auth token
        token, _ = Token.objects.get_or_create(user=user)
        
        return Response({
            'message': message,
            'token': token.key,
            'user': {
                'id': user.id,
                'email': user.email,
                'username': user.username,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'entity_name': profile.entity_name,
                'is_verified': True,
            }
        })
    else:
        return Response({'error': message}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([AllowAny])
def resend_verification(request):
    """Resend the verification code to user's email."""
    email = request.data.get('email', '').strip().lower()
    
    if not email:
        return Response({'error': 'Email is required'}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        user = User.objects.get(email=email)
        profile = user.profile
    except User.DoesNotExist:
        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)
    except UserProfile.DoesNotExist:
        return Response({'error': 'User profile not found'}, status=status.HTTP_404_NOT_FOUND)
    
    if profile.is_email_verified:
        return Response({'message': 'Email is already verified'})
    
    # Generate new code
    code = profile.generate_verification_code()
    
    # Send email
    try:
        send_mail(
            subject=f'[Chirongo Cloud] Verify Your Email - Code: {code}',
            message=f'''Hello {profile.representative},

Your new verification code is: {code}

This code will expire in 24 hours.

Best regards,
Chirongo Cloud Team
''',
            from_email=django_settings.DEFAULT_FROM_EMAIL,
            recipient_list=[email],
            fail_silently=False,
        )
        return Response({'message': 'Verification code sent successfully'})
    except Exception as e:
        return Response(
            {'error': f'Failed to send email: {str(e)}'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(['POST'])
@permission_classes([AllowAny])
def login_user(request):
    """
    Login user with email and password.
    Returns auth token on success.
    
    For admin users with MFA enabled, returns mfa_required=True and mfa_challenge_id
    instead of a token. The token is issued after MFA verification.
    """
    from django.core.cache import cache
    import secrets as py_secrets
    
    email = request.data.get('email', '').strip().lower()
    password = request.data.get('password', '')
    
    if not email or not password:
        return Response(
            {'error': 'Email and password are required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    # Try to find user by email
    try:
        user = User.objects.get(email=email)
    except User.DoesNotExist:
        return Response(
            {'error': 'Invalid email or password'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    
    # Check password
    if not user.check_password(password):
        return Response(
            {'error': 'Invalid email or password'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    
    # Check if user is active (email verified)
    if not user.is_active:
        try:
            profile = user.profile
            if not profile.is_email_verified:
                return Response({
                    'error': 'Please verify your email before logging in',
                    'requires_verification': True,
                    'email': email,
                }, status=status.HTTP_403_FORBIDDEN)
        except UserProfile.DoesNotExist:
            pass
        return Response(
            {'error': 'Account is inactive'},
            status=status.HTTP_403_FORBIDDEN
        )
    
    # Get profile info
    is_viewer = False
    try:
        profile = user.profile
        profile_data = {
            'entity_name': profile.entity_name,
            'contact': profile.contact,
            'location': profile.location,
            'representative': profile.representative,
            'address': profile.address,
            'project': profile.project,
            'is_viewer': profile.is_viewer,
            'is_billing_only': profile.is_billing_only,
        }
        must_change_password = profile.must_change_password
        admin_mfa_enabled = profile.admin_totp_enabled if user.is_staff else False
        mfa_setup_required = user.is_staff and not profile.admin_totp_enabled
        is_viewer = profile.is_viewer
    except UserProfile.DoesNotExist:
        profile_data = {'project': 'masvingo', 'is_viewer': False, 'is_billing_only': False}
        must_change_password = False
        admin_mfa_enabled = False
        mfa_setup_required = user.is_staff

    # If admin has MFA enabled, require MFA verification before issuing token
    if user.is_staff and admin_mfa_enabled:
        # Create MFA challenge
        challenge_id = py_secrets.token_urlsafe(32)
        cache_key = f'mfa_challenge:{challenge_id}'
        expiry = getattr(django_settings, 'MFA_CHALLENGE_EXPIRY_SECONDS', 300)
        cache.set(cache_key, {'user_id': user.id}, timeout=expiry)

        return Response({
            'token': None,
            'mfa_required': True,
            'mfa_challenge_id': challenge_id,
            'user': {
                'id': user.id,
                'email': user.email,
                'is_admin': True,
                'is_viewer': False,
            },
            'must_change_password': must_change_password,
        })

    # Update last_login
    user.last_login = timezone.now()
    user.save(update_fields=['last_login'])

    # Issue token:
    # - Viewer accounts: per-device session token (max 10 concurrent devices)
    # - Everyone else: standard shared DRF token
    if is_viewer:
        device_info = request.META.get('HTTP_USER_AGENT', '')[:500]
        ip_address = (
            request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip()
            or request.META.get('REMOTE_ADDR')
        )
        session = UserDeviceSession.create_session(
            user=user,
            device_info=device_info,
            ip_address=ip_address or None,
        )
        token_key = session.token
    else:
        token, _ = Token.objects.get_or_create(user=user)
        token_key = token.key

    return Response({
        'token': token_key,
        'user': {
            'id': user.id,
            'email': user.email,
            'username': user.username,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'is_admin': user.is_staff or user.is_superuser,
            **profile_data,
        },
        'must_change_password': must_change_password,
        'mfa_required': False,
        'mfa_setup_required': mfa_setup_required,
    })


@api_view(['POST'])
@permission_classes([AllowAny])
def mfa_verify(request):
    """
    POST /api/auth/mfa/verify
    Verify MFA challenge and return auth token.
    """
    from .admin_views import verify_mfa_challenge
    
    challenge_id = request.data.get('challenge_id', '').strip()
    code = request.data.get('code', '').strip()
    recovery_code = request.data.get('recovery_code', '').strip()
    
    if not challenge_id:
        return Response({'error': 'Challenge ID is required'}, status=status.HTTP_400_BAD_REQUEST)
    
    if not code and not recovery_code:
        return Response({'error': 'Verification code or recovery code is required'}, status=status.HTTP_400_BAD_REQUEST)
    
    success, user, error = verify_mfa_challenge(challenge_id, code=code, recovery_code=recovery_code)
    
    if not success:
        return Response({'error': error or 'Invalid verification'}, status=status.HTTP_401_UNAUTHORIZED)
    
    # Update last_login
    user.last_login = timezone.now()
    user.save(update_fields=['last_login'])
    
    # Get or create token
    token, _ = Token.objects.get_or_create(user=user)
    
    # Get profile info
    try:
        profile = user.profile
        profile_data = {
            'entity_name': profile.entity_name,
            'contact': profile.contact,
            'location': profile.location,
            'representative': profile.representative,
            'address': profile.address,
            'project': profile.project,
        }
        must_change_password = profile.must_change_password
    except UserProfile.DoesNotExist:
        profile_data = {'project': 'masvingo'}
        must_change_password = False
    
    return Response({
        'token': token.key,
        'user': {
            'id': user.id,
            'email': user.email,
            'username': user.username,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'is_admin': user.is_staff or user.is_superuser,
            **profile_data,
        },
        'must_change_password': must_change_password,
    })


@api_view(['POST'])
def logout_user(request):
    """Logout user by deleting their token."""
    try:
        request.user.auth_token.delete()
    except:
        pass
    return Response({'message': 'Logged out successfully'})


# ==================== DEVICE ENDPOINTS ====================

@api_view(['GET', 'POST'])
def devices(request):
    if request.method == 'GET':
        qs = _device_queryset_with_status().order_by('id')
        serializer = DeviceSerializer(qs, many=True)
        return Response(serializer.data)

    serializer = DeviceSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    device = serializer.save()
    # Return with status fields
    device = _device_queryset_with_status().get(pk=device.pk)
    return Response(DeviceSerializer(device).data, status=status.HTTP_201_CREATED)


@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
def device_detail(request, device_id: int):
    try:
        device = _device_queryset_with_status().get(pk=device_id)
    except Device.DoesNotExist:
        return Response({'detail': 'Not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(DeviceSerializer(device).data)

    if request.method == 'DELETE':
        device.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    partial = request.method == 'PATCH'
    serializer = DeviceSerializer(instance=device, data=request.data, partial=partial)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    device = _device_queryset_with_status().get(pk=device_id)
    return Response(DeviceSerializer(device).data)


@api_view(['POST'])
def update_tank_settings(request):
    """
    POST /api/devices/tank-settings
    Updates tank height and radius settings for devices based on sensor settings from frontend
    
    Request body:
    {
        "settings": {
            "9YA123F0TFZ69A7T_ai1": {"tankHeight": 4.6, "tankRadius": 2.5, ...},
            "9YA123F0TFZ69A7T_ai2": {"tankHeight": 10.0, "tankRadius": 1.0, ...},
            ...

    
        },
        "alarm_recipients": {
            "9YA123F0TFZ69A7T": ["a@example.com", "b@example.com"],
            "AZ805X1845U5C7DL": "c@example.com, d@example.com"
        }
    }
    """
    settings = request.data.get('settings', {})
    alarm_recipients = request.data.get('alarm_recipients', None)

    def _normalize_emails(value) -> list[str]:
        import re

        if value is None:
            return []

        parts: list[str] = []
        if isinstance(value, str):
            parts = re.split(r"[\s,]+", value)
        elif isinstance(value, list):
            for item in value:
                if item is None:
                    continue
                if isinstance(item, str):
                    parts.extend(re.split(r"[\s,]+", item))
        else:
            return []

        emails = [p.strip().lower() for p in parts if isinstance(p, str) and p.strip()]
        # de-dupe while preserving order
        seen = set()
        out: list[str] = []
        for e in emails:
            if e in seen:
                continue
            seen.add(e)
            out.append(e)
        return out

    # Validate alarm_recipients (if provided) before making DB changes
    if alarm_recipients is not None and not isinstance(alarm_recipients, dict):
        return Response({'detail': 'alarm_recipients must be an object mapping gateway_id -> emails'}, status=status.HTTP_400_BAD_REQUEST)

    if isinstance(alarm_recipients, dict) and alarm_recipients:
        validator = EmailValidator()
        invalid: dict[str, list[str]] = {}
        for gateway_id, value in alarm_recipients.items():
            emails = _normalize_emails(value)
            for email in emails:
                try:
                    validator(email)
                except ValidationError:
                    invalid.setdefault(gateway_id, []).append(email)
        if invalid:
            return Response(
                {'detail': 'Invalid email address(es) in alarm_recipients', 'invalid_emails': invalid},
                status=status.HTTP_400_BAD_REQUEST,
            )
    
    # Group by gateway_id
    gateway_settings = {}
    for key, value in settings.items():
        parts = key.split('_')
        if len(parts) != 2:
            continue
        gateway_id, ai_id = parts
        if gateway_id not in gateway_settings:
            gateway_settings[gateway_id] = {}

        invert_present = 'invertLevelAlarm' in value
        full_present = 'fullSupplyAlarm' in value
        reminder_present = 'alarmReminderIntervalSeconds' in value

        invert = value.get('invertLevelAlarm', None)
        full = value.get('fullSupplyAlarm', None)
        try:
            invert = float(invert) if invert is not None and invert != '' else None
        except (TypeError, ValueError):
            invert = None
        try:
            full = float(full) if full is not None and full != '' else None
        except (TypeError, ValueError):
            full = None

        reminder_seconds = value.get('alarmReminderIntervalSeconds', None)
        try:
            reminder_seconds = int(reminder_seconds) if reminder_seconds is not None and reminder_seconds != '' else None
        except (TypeError, ValueError):
            reminder_seconds = None
        if reminder_seconds is not None and reminder_seconds <= 0:
            reminder_seconds = None

        gateway_settings[gateway_id][ai_id] = {
            'height': value.get('tankHeight', 10.0),
            'radius': value.get('tankRadius', 1.0),
            'invert': invert,
            'full': full,
            'reminder_seconds': reminder_seconds,
            'invert_present': invert_present,
            'full_present': full_present,
            'reminder_present': reminder_present,
        }
    
    # Update or create devices with tank settings
    updated_count = 0
    for gateway_id, ai_settings in gateway_settings.items():
        device, created = Device.objects.get_or_create(
            gateway_id=gateway_id,
            defaults={'name': f'Device {gateway_id}'}
        )
        
        # Update tank heights and radii
        if 'ai1' in ai_settings:
            device.ai1_tank_height = ai_settings['ai1']['height']
            device.ai1_tank_radius = ai_settings['ai1']['radius']
            if ai_settings['ai1'].get('invert_present'):
                device.ai1_invert_level_alarm = ai_settings['ai1'].get('invert', None)
            if ai_settings['ai1'].get('full_present'):
                device.ai1_full_supply_alarm = ai_settings['ai1'].get('full', None)
            if ai_settings['ai1'].get('reminder_present'):
                device.ai1_alarm_reminder_interval_seconds = ai_settings['ai1'].get('reminder_seconds', None)
        if 'ai2' in ai_settings:
            device.ai2_tank_height = ai_settings['ai2']['height']
            device.ai2_tank_radius = ai_settings['ai2']['radius']
            if ai_settings['ai2'].get('invert_present'):
                device.ai2_invert_level_alarm = ai_settings['ai2'].get('invert', None)
            if ai_settings['ai2'].get('full_present'):
                device.ai2_full_supply_alarm = ai_settings['ai2'].get('full', None)
            if ai_settings['ai2'].get('reminder_present'):
                device.ai2_alarm_reminder_interval_seconds = ai_settings['ai2'].get('reminder_seconds', None)
        if 'ai3' in ai_settings:
            device.ai3_tank_height = ai_settings['ai3']['height']
            device.ai3_tank_radius = ai_settings['ai3']['radius']
            if ai_settings['ai3'].get('invert_present'):
                device.ai3_invert_level_alarm = ai_settings['ai3'].get('invert', None)
            if ai_settings['ai3'].get('full_present'):
                device.ai3_full_supply_alarm = ai_settings['ai3'].get('full', None)
            if ai_settings['ai3'].get('reminder_present'):
                device.ai3_alarm_reminder_interval_seconds = ai_settings['ai3'].get('reminder_seconds', None)
        
        device.save()
        updated_count += 1

        # If alarm recipients are provided, update the device's recipients list too
        if isinstance(alarm_recipients, dict) and gateway_id in alarm_recipients:
            desired = set(_normalize_emails(alarm_recipients.get(gateway_id)))

            existing = list(AlarmNotificationRecipient.objects.filter(device=device))
            existing_by_email = {r.email.lower(): r for r in existing}

            # Activate or create desired recipients
            for email in desired:
                recipient = existing_by_email.get(email)
                if recipient is None:
                    AlarmNotificationRecipient.objects.create(device=device, email=email, is_active=True)
                elif not recipient.is_active:
                    recipient.is_active = True
                    recipient.save(update_fields=['is_active', 'updated_at'])

            # Deactivate recipients that are no longer desired
            for recipient in existing:
                if recipient.email.lower() not in desired and recipient.is_active:
                    recipient.is_active = False
                    recipient.save(update_fields=['is_active', 'updated_at'])
    
    return Response({
        'detail': f'Updated tank settings for {updated_count} devices',
        'updated_gateways': list(gateway_settings.keys())
    })


@api_view(['GET'])
def calibrated_readings(request):
    """
    GET /api/readings/calibrated
    Retrieve calibrated water level and volume readings.
    
    Query params:
    - gateway_id: Filter by gateway
    - channel: Filter by channel (I1, I2, I3)
    - sensor_name: Filter by sensor name
    - start_date: ISO timestamp (e.g., 2026-01-01T00:00:00Z)
    - end_date: ISO timestamp
    - page: Page number for pagination
    - page_size: Results per page (default: 50, max: 500)
    - downsample: Downsample aggregation ('daily' or 'hourly')
    """
    queryset = CalibratedReading.objects.all()
    
    # Scope to project gateways
    project = 'masvingo'
    try:
        profile = getattr(request.user, 'profile', None)
        if profile and getattr(profile, 'project', None):
            project = str(profile.project).strip().lower()
    except Exception:
        project = 'masvingo'

    if project == 'masvingo':
        queryset = queryset.filter(gateway_id__in=['9YA123F0TFZ69A7T', 'AZ805X1845U5C7DL'])
    elif project == 'mutare':
        queryset = queryset.filter(gateway_id__startswith='LORAWAN_')
        
    # Apply filters
    gateway_id = request.query_params.get('gateway_id')
    if gateway_id:
        queryset = queryset.filter(gateway_id=gateway_id)
    
    channel = request.query_params.get('channel')
    if channel:
        queryset = queryset.filter(channel=channel)
    
    sensor_name = request.query_params.get('sensor_name')
    if sensor_name:
        queryset = queryset.filter(sensor_name=sensor_name)
    
    # Date range filtering
    start_date = request.query_params.get('start_date')
    if start_date:
        queryset = queryset.filter(timestamp__gte=start_date)
    
    end_date = request.query_params.get('end_date')
    if end_date:
        queryset = queryset.filter(timestamp__lte=end_date)
    
    # Downsampling support for analytics performance over large datasets
    downsample = request.query_params.get('downsample')
    if downsample in ('daily', 'hourly'):
        from django.db.models import Avg, Min, Max
        from django.db.models.functions import TruncHour, TruncDay
        from django.utils.dateparse import parse_datetime
        from datetime import timezone

        # Subsample to speed up database scan for large intervals
        if start_date:
            try:
                start_dt = parse_datetime(start_date)
                if start_dt:
                    if not start_dt.tzinfo:
                        start_dt = start_dt.replace(tzinfo=timezone.utc)
                    end_dt = timezone.now()
                    duration = end_dt - start_dt
                    days = duration.total_seconds() / 86400
                    
                    if days > 60:
                        # 90 days+: sample every 120th record
                        queryset = queryset.extra(where=["MOD(id, 120) = 0"])
                    elif days > 14:
                        # 30 days: sample every 40th record
                        queryset = queryset.extra(where=["MOD(id, 40) = 0"])
                    elif days > 3:
                        # 7 days: sample every 10th record
                        queryset = queryset.extra(where=["MOD(id, 10) = 0"])
            except Exception:
                pass

        if downsample == 'daily':
            trunc_func = TruncDay('timestamp')
        else:
            trunc_func = TruncHour('timestamp')

        # Group by gateway, channel, and truncated timestamp
        grouped_qs = queryset.annotate(
            bucket_time=trunc_func
        ).values(
            'gateway_id', 'channel', 'bucket_time'
        ).annotate(
            id=Min('id'),
            sensor_name=Max('sensor_name'),
            level_meters=Avg('level_meters'),
            volume_liters=Avg('volume_liters'),
            tank_height=Max('tank_height'),
            tank_radius=Max('tank_radius'),
            raw_value=Avg('raw_value'),
            timestamp=Min('bucket_time')
        ).order_by('timestamp')

        # ModelSerializer supports dictionary list input
        serializer = CalibratedReadingSerializer(grouped_qs, many=True)
        return Response(serializer.data)
    
    # Pagination
    paginator = StandardPagination()
    page = paginator.paginate_queryset(queryset, request)
    
    if page is not None:
        serializer = CalibratedReadingSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
    
    serializer = CalibratedReadingSerializer(queryset, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def calibrated_latest_per_tank(request):
    """
    GET /api/readings/calibrated/latest
    Returns the single most recent calibrated reading for each gateway+channel combination,
    scoped to the logged-in user's project.

    - masvingo: fixed radar gateways used by Masvingo dashboard
    - mutare: LoRaWAN virtual gateways (gateway_id starts with 'LORAWAN_')
    """
    from django.db.models import Max

    # Determine project scope from user profile (safe default: masvingo)
    project = 'masvingo'
    try:
        profile = getattr(request.user, 'profile', None)
        if profile and getattr(profile, 'project', None):
            project = str(profile.project).strip().lower()
    except Exception:
        project = 'masvingo'

    base_qs = CalibratedReading.objects.all()

    # Project-level gateway filtering
    if project == 'masvingo':
        # Masvingo has five dashboard tanks mapped to fixed gateway/channel pairs.
        # Use indexed point lookups instead of a full-table grouped MAX; the
        # historical calibrated_readings table can be large when sensors have
        # been offline for a while.
        masvingo_pairs = [
            ('9YA123F0TFZ69A7T', 'I1'),
            ('9YA123F0TFZ69A7T', 'I2'),
            ('9YA123F0TFZ69A7T', 'I3'),
            ('AZ805X1845U5C7DL', 'I1'),
            ('AZ805X1845U5C7DL', 'I2'),
        ]
        pair_set = set(masvingo_pairs)
        latest_ids = []
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT gateway_id, channel, MAX(timestamp) AS latest_ts
                FROM calibrated_readings FORCE INDEX (calibrated__gateway_bb4097_idx)
                WHERE (
                    gateway_id = '9YA123F0TFZ69A7T' AND channel IN ('I1', 'I2', 'I3')
                ) OR (
                    gateway_id = 'AZ805X1845U5C7DL' AND channel IN ('I1', 'I2')
                )
                GROUP BY gateway_id, channel
                """
            )
            latest_timestamps = {
                (gateway_id, channel): latest_ts
                for gateway_id, channel, latest_ts in cursor.fetchall()
                if (gateway_id, channel) in pair_set and latest_ts is not None
            }

            for gateway_id, channel in masvingo_pairs:
                latest_ts = latest_timestamps.get((gateway_id, channel))
                if latest_ts is None:
                    continue

                cursor.execute(
                    """
                    SELECT id
                    FROM calibrated_readings FORCE INDEX (calibrated__gateway_bb4097_idx)
                    WHERE gateway_id = %s AND channel = %s AND timestamp = %s
                    ORDER BY id DESC
                    LIMIT 1
                    """,
                    [gateway_id, channel, latest_ts],
                )
                row = cursor.fetchone()
                if row:
                    latest_ids.append(row[0])

        readings = base_qs.filter(id__in=latest_ids)
        readings_by_pair = {(r.gateway_id, r.channel): r for r in readings}
        ordered_readings = [readings_by_pair[pair] for pair in masvingo_pairs if pair in readings_by_pair]
        serializer = CalibratedReadingSerializer(ordered_readings, many=True)
        return Response(serializer.data)
    elif project == 'mutare':
        base_qs = base_qs.filter(gateway_id__startswith='LORAWAN_')

    # Get latest reading per tank using timestamp-aware grouping.
    # For ties at same timestamp, pick highest id.
    latest_by_tank = (
        base_qs.values('gateway_id', 'channel')
        .annotate(latest_ts=Max('timestamp'))
    )

    latest_ids = []
    for row in latest_by_tank:
        gw = row.get('gateway_id')
        ch = row.get('channel')
        ts = row.get('latest_ts')
        if gw is None or ch is None or ts is None:
            continue

        latest_id = (
            base_qs.filter(gateway_id=gw, channel=ch, timestamp=ts)
            .order_by('-id')
            .values_list('id', flat=True)
            .first()
        )
        if latest_id:
            latest_ids.append(latest_id)

    readings = base_qs.filter(id__in=latest_ids).order_by('gateway_id', 'channel')
    serializer = CalibratedReadingSerializer(readings, many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([AllowAny])
def latest_ai_reading(request):
    device_id = request.query_params.get('device_id')
    gateway_id = request.query_params.get('gateway_id')

    qs = AiReading.objects.select_related('device').order_by('-received_at')

    if device_id:
        qs = qs.filter(device_id=device_id)
    elif gateway_id:
        qs = qs.filter(gateway_id=gateway_id)
    else:
        return Response({'detail': 'device_id or gateway_id is required'}, status=status.HTTP_400_BAD_REQUEST)

    reading = qs.first()
    if not reading:
        return Response({'detail': 'No readings'}, status=status.HTTP_404_NOT_FOUND)

    alarms = evaluate_alarms_for_reading(reading.device, reading)
    return Response({
        'device_id': reading.device_id,
        'gateway_id': reading.gateway_id,
        'timestamp': reading.received_at.isoformat(),
        'AI1': reading.ai1,
        'AI2': reading.ai2,
        'AI3': reading.ai3,
        'alarms': alarms,
    })


@api_view(['GET'])
def ai_history(request):
    device_id = request.query_params.get('device_id')
    if not device_id:
        return Response({'detail': 'device_id is required'}, status=status.HTTP_400_BAD_REQUEST)

    start_date = request.query_params.get('from') or request.query_params.get('start_date')
    end_date = request.query_params.get('to') or request.query_params.get('end_date')

    qs = AiReading.objects.filter(device_id=device_id).order_by('-received_at')
    if start_date:
        qs = qs.filter(received_at__gte=start_date)
    if end_date:
        qs = qs.filter(received_at__lte=end_date)

    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    serializer = AiReadingSerializer(page, many=True)
    return paginator.get_paginated_response(serializer.data)


@api_view(['GET', 'POST', 'PUT', 'PATCH'])
def alarm_config(request):
    device_id = request.query_params.get('device_id')
    if not device_id:
        return Response({'detail': 'device_id is required'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        device = Device.objects.get(pk=device_id)
    except Device.DoesNotExist:
        return Response({'detail': 'Device not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        config, _ = AlarmConfig.objects.get_or_create(device=device)
        return Response(AlarmConfigSerializer(config).data)

    config, _ = AlarmConfig.objects.get_or_create(device=device)
    partial = request.method in ('PATCH', 'POST')
    serializer = AlarmConfigSerializer(instance=config, data=request.data, partial=partial)
    serializer.is_valid(raise_exception=True)
    serializer.save(device=device)
    return Response(serializer.data)


@api_view(['GET'])
def alarm_events(request):
    device_id = request.query_params.get('device_id')
    start_date = request.query_params.get('from') or request.query_params.get('start_date')
    end_date = request.query_params.get('to') or request.query_params.get('end_date')

    qs = AlarmEvent.objects.all().order_by('-triggered_at')
    if device_id:
        qs = qs.filter(device_id=device_id)
    if str(request.query_params.get('unacknowledged', '')).lower() in ('1', 'true', 'yes'):
        qs = qs.filter(acknowledged=False)
    if start_date:
        qs = qs.filter(triggered_at__gte=start_date)
    if end_date:
        qs = qs.filter(triggered_at__lte=end_date)

    paginator = StandardPagination()
    page = paginator.paginate_queryset(qs, request)
    serializer = AlarmEventSerializer(page, many=True)
    return paginator.get_paginated_response(serializer.data)


@api_view(['POST'])
def alarm_ack(request, event_id: int):
    try:
        event = AlarmEvent.objects.get(pk=event_id)
    except AlarmEvent.DoesNotExist:
        return Response({'detail': 'Not found'}, status=status.HTTP_404_NOT_FOUND)

    if event.acknowledged:
        return Response(AlarmEventSerializer(event).data)

    event.acknowledged = True
    event.acknowledged_at = timezone.now()
    event.acknowledged_by = request.user
    event.save(update_fields=['acknowledged', 'acknowledged_at', 'acknowledged_by'])
    return Response(AlarmEventSerializer(event).data)


@api_view(['GET', 'POST'])
def alarm_recipients(request):
    """List or add email recipients for alarm notifications.

    Query params:
      - device_id (optional): filter recipients by device
    """
    device_id = request.query_params.get('device_id')

    if request.method == 'GET':
        qs = AlarmNotificationRecipient.objects.all().order_by('email')
        if device_id:
            qs = qs.filter(device_id=device_id)
        return Response(AlarmNotificationRecipientSerializer(qs, many=True).data)

    serializer = AlarmNotificationRecipientSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    recipient = serializer.save()
    return Response(AlarmNotificationRecipientSerializer(recipient).data, status=status.HTTP_201_CREATED)


@api_view(['DELETE'])
def alarm_recipient_delete(request, recipient_id: int):
    try:
        recipient = AlarmNotificationRecipient.objects.get(pk=recipient_id)
    except AlarmNotificationRecipient.DoesNotExist:
        return Response({'detail': 'Not found'}, status=status.HTTP_404_NOT_FOUND)

    recipient.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['GET'])
def latest_readings(request):
    """
    GET /api/latest
    Returns latest tank level readings, optionally filtered by gateway.
    
    Query params:
        - gateway_id: Filter by specific gateway (optional)
        - limit: Number of readings per tank (default 1)
    """
    gateway_id = request.query_params.get('gateway_id')
    limit = int(request.query_params.get('limit', 1))
    limit = min(limit, 100)  # Cap at 100
    
    # Get latest reading for each channel per gateway
    queryset = AnalogueReading.objects.all()
    
    if gateway_id:
        queryset = queryset.filter(gateway_id=gateway_id)
    
    # Get distinct gateways
    gateways = queryset.values_list('gateway_id', flat=True).distinct()
    
    result = []
    tz_offset = timedelta(hours=django_settings.TIMEZONE_OFFSET_HOURS)
    
    for gw_id in gateways:
        gw_readings = queryset.filter(gateway_id=gw_id)
        
        # Get latest readings per channel
        tanks = {}
        tanks_raw = {}
        latest_time = None
        
        for channel in ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7', 'I8']:
            reading = gw_readings.filter(channel=channel).first()
            if reading:
                tanks[channel] = round(reading.level_meters, 2)
                tanks_raw[channel] = round(reading.raw_value, 2)
                if latest_time is None or reading.received_at > latest_time:
                    latest_time = reading.received_at
        
        if tanks:
            result.append({
                'gateway_id': gw_id,
                'timestamp': (latest_time + tz_offset).isoformat() if latest_time else None,
                'tanks': tanks,
                'raw_ma': tanks_raw,
            })
    
    return Response({
        'count': len(result),
        'results': result,
    })


@api_view(['GET'])
def history(request):
    """
    GET /api/history
    Returns historical readings with filters and pagination.
    
    Query params:
        - gateway_id: Filter by gateway
        - channel: Filter by channel (I1, I2, etc.)
        - start_date: Start of date range (ISO format)
        - end_date: End of date range (ISO format)
        - page: Page number
        - page_size: Results per page (max 500)
    """
    gateway_id = request.query_params.get('gateway_id')
    channel = request.query_params.get('channel')
    start_date = request.query_params.get('start_date')
    end_date = request.query_params.get('end_date')
    
    queryset = AnalogueReading.objects.all()
    
    if gateway_id:
        queryset = queryset.filter(gateway_id=gateway_id)
    
    if channel:
        queryset = queryset.filter(channel=channel.upper())
    
    if start_date:
        queryset = queryset.filter(received_at__gte=start_date)
    
    if end_date:
        queryset = queryset.filter(received_at__lte=end_date)
    
    paginator = StandardPagination()
    page = paginator.paginate_queryset(queryset, request)
    
    if page is not None:
        serializer = AnalogueReadingSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
    
    serializer = AnalogueReadingSerializer(queryset[:100], many=True)
    return Response(serializer.data)


@api_view(['GET'])
@permission_classes([AllowAny])
def gateway_status_list(request):
    """
    GET /api/gateways
    Returns status of all gateways.
    """
    statuses = GatewayStatus.objects.all()
    serializer = GatewayStatusSerializer(statuses, many=True)
    return Response(serializer.data)


@api_view(['PATCH'])
def gateway_status_detail(request, gateway_id):
    """
    PATCH /api/gateways/<gateway_id>
    Update gateway fields (name, latitude, longitude, location).
    """
    try:
        gw = GatewayStatus.objects.get(gateway_id=gateway_id)
    except GatewayStatus.DoesNotExist:
        return Response({'detail': 'Gateway not found'}, status=status.HTTP_404_NOT_FOUND)

    allowed = {'name', 'latitude', 'longitude', 'location'}
    data = {k: v for k, v in request.data.items() if k in allowed}
    serializer = GatewayStatusSerializer(gw, data=data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(['GET'])
def raw_messages(request):
    """
    GET /api/messages
    Returns raw MQTT messages for auditing.
    
    Query params:
        - gateway_id: Filter by gateway
        - limit: Max messages (default 50)
    """
    gateway_id = request.query_params.get('gateway_id')
    limit = int(request.query_params.get('limit', 50))
    limit = min(limit, 500)
    
    queryset = GatewayMessage.objects.all()
    
    if gateway_id:
        queryset = queryset.filter(gateway_id=gateway_id)
    
    queryset = queryset[:limit]
    serializer = GatewayMessageSerializer(queryset, many=True)
    return Response(serializer.data)


@api_view(['GET', 'PUT', 'PATCH'])
def user_settings(request):
    """
    GET /api/settings - Get user's saved settings
    PUT/PATCH /api/settings - Save user's settings

    Settings include:
        - gateway_names: Custom gateway display names
        - sensor_names: Custom sensor/tank display names
        - sensor_settings: Tank calibration (height, radius, alarms)
        - alarm_recipients: Alarm email recipients per gateway

    Viewer accounts inherit settings from the non-viewer account in the same
    project (read-only mirror).  Write requests from viewers are rejected.
    """
    # Viewer accounts: block writes and proxy reads to the main account.
    try:
        profile = request.user.profile
        is_viewer = getattr(profile, 'is_viewer', False)
    except Exception:
        is_viewer = False

    if is_viewer:
        if request.method in ('PUT', 'PATCH'):
            return Response({'detail': 'Viewer accounts cannot modify settings.'}, status=status.HTTP_403_FORBIDDEN)

        # Resolve the source account:
        # 1. Use the explicit viewer_source_email link if set.
        # 2. Fall back to first non-viewer account in the same project.
        main_user = None
        source_email = getattr(profile, 'viewer_source_email', '')
        if source_email:
            try:
                main_user = User.objects.get(email=source_email)
            except User.DoesNotExist:
                pass
        if main_user is None:
            project = getattr(profile, 'project', None)
            if project:
                main_profile = (
                    UserProfile.objects
                    .filter(project=project, is_viewer=False)
                    .select_related('user')
                    .first()
                )
                if main_profile:
                    main_user = main_profile.user

        if main_user:
            settings_obj, _ = UserSettings.objects.get_or_create(user=main_user)
        else:
            settings_obj, _ = UserSettings.objects.get_or_create(user=request.user)

        return Response({
            'gateway_names': settings_obj.gateway_names or {},
            'sensor_names': settings_obj.sensor_names or {},
            'sensor_settings': settings_obj.sensor_settings or {},
            'alarm_recipients': getattr(settings_obj, 'alarm_recipients', None) or {},
            'updated_at': settings_obj.updated_at,
        })

    # Get or create user settings
    settings_obj, created = UserSettings.objects.get_or_create(user=request.user)
    
    if request.method == 'GET':
        return Response({
            'gateway_names': settings_obj.gateway_names or {},
            'sensor_names': settings_obj.sensor_names or {},
            'sensor_settings': settings_obj.sensor_settings or {},
            'alarm_recipients': getattr(settings_obj, 'alarm_recipients', None) or {},
            'updated_at': settings_obj.updated_at,
        })
    
    # PUT or PATCH - update settings
    data = request.data
    
    if 'gateway_names' in data:
        settings_obj.gateway_names = data['gateway_names']

        # Sync user-friendly gateway names into Device.name so server-side email alerts
        # use the same names the frontend displays.
        try:
            gateway_names = settings_obj.gateway_names or {}
            if isinstance(gateway_names, dict):
                for gateway_id, display_name in gateway_names.items():
                    if not gateway_id:
                        continue
                    if not isinstance(display_name, str):
                        continue
                    display_name = display_name.strip()
                    if not display_name:
                        continue

                    # Update any existing active devices for this gateway.
                    updated = Device.objects.filter(gateway_id=gateway_id, is_active=True).update(name=display_name)
                    if updated == 0:
                        # If no device exists yet (e.g. before first ingestion), create one.
                        Device.objects.create(
                            gateway_id=gateway_id,
                            name=display_name,
                            description='Created from user settings (gateway name)',
                            is_active=True,
                        )
        except Exception:
            # Settings save should not fail just because device sync failed.
            pass
    if 'sensor_names' in data:
        settings_obj.sensor_names = data['sensor_names']
    if 'sensor_settings' in data:
        settings_obj.sensor_settings = data['sensor_settings']
    if 'alarm_recipients' in data:
        settings_obj.alarm_recipients = data['alarm_recipients']
    
    settings_obj.save()
    
    return Response({
        'gateway_names': settings_obj.gateway_names or {},
        'sensor_names': settings_obj.sensor_names or {},
        'sensor_settings': settings_obj.sensor_settings or {},
        'alarm_recipients': getattr(settings_obj, 'alarm_recipients', None) or {},
        'updated_at': settings_obj.updated_at,
        'message': 'Settings saved successfully',
    })


@api_view(['GET'])
def storage_stats(request):
    """GET /api/storage/stats

    Used by the dashboard "Storage Breakdown" widget.

    - total_db_bytes: best-effort estimate (MySQL: data+index; SQLite: pages)
    - received_bytes_by_gateway: sum of raw MQTT payload size (approx) grouped by gateway
    - received_total_bytes: sum(received_bytes_by_gateway)
    """

    total_db_bytes = None
    try:
        vendor = getattr(connection, 'vendor', None)
        if vendor == 'mysql':
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT COALESCE(SUM(data_length + index_length), 0)
                    FROM information_schema.tables
                    WHERE table_schema = DATABASE()
                    """
                )
                total_db_bytes = int((cursor.fetchone() or [0])[0] or 0)
        elif vendor == 'sqlite':
            with connection.cursor() as cursor:
                cursor.execute('PRAGMA page_count;')
                page_count = int((cursor.fetchone() or [0])[0] or 0)
                cursor.execute('PRAGMA page_size;')
                page_size = int((cursor.fetchone() or [0])[0] or 0)
                total_db_bytes = int(page_count * page_size)
    except Exception:
        total_db_bytes = None

    by_gateway_qs = (
        GatewayMessage.objects.values('gateway_id')
        .annotate(bytes=Sum(Length('payload_raw')))
        .order_by('gateway_id')
    )

    received_bytes_by_gateway = {}
    received_total_bytes = 0
    for row in by_gateway_qs:
        gateway_id = row.get('gateway_id')
        bytes_val = int(row.get('bytes') or 0)
        received_bytes_by_gateway[gateway_id] = bytes_val
        received_total_bytes += bytes_val

    return Response(
        {
            'total_db_bytes': total_db_bytes,
            'received_bytes_by_gateway': received_bytes_by_gateway,
            'received_total_bytes': received_total_bytes,
        }
    )


@api_view(['GET'])
def dashboard_activity(request):
    """GET /api/dashboard/activity

    Returns daily counts for the last N days.
    - alerts: AlarmEvent count (includes level alarms and gateway offline events)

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

    qs = (
        AlarmEvent.objects.filter(triggered_at__date__gte=start_date)
        .annotate(day=TruncDate('triggered_at'))
        .values('day')
        .annotate(
            level_alerts=Count(
                'id',
                filter=Q(event_type__in=[AlarmEvent.TYPE_INVERT, AlarmEvent.TYPE_FULL]),
            ),
            offline_alerts=Count(
                'id',
                filter=Q(event_type=AlarmEvent.TYPE_GATEWAY_OFFLINE),
            ),
        )
        .order_by('day')
    )

    by_day = {
        row['day']: {
            'level_alerts': int(row.get('level_alerts') or 0),
            'offline_alerts': int(row.get('offline_alerts') or 0),
        }
        for row in qs
    }

    results = []
    for i in range(days):
        d = start_date + timedelta(days=i)
        counts = by_day.get(d, None) or {}
        results.append(
            {
                'date': d.isoformat(),
                'level_alerts': int(counts.get('level_alerts', 0)),
                'offline_alerts': int(counts.get('offline_alerts', 0)),
            }
        )

    return Response({'days': results})


@api_view(['GET'])
def dashboard_signal_strength(request):
    """GET /api/dashboard/signal-strength

    Approximates gateway "signal strength" using uptime hours.

    Definition:
      - A gateway is considered "up" for an hour if we received at least one message
        during that hour.
      - Uptime % = up_hours / window_hours * 100
      - Avg signal strength = average across gateways.

    Query params:
      - hours: integer (default 24, max 168)
    """

    try:
        window_hours = int(request.query_params.get('hours', 24))
    except (TypeError, ValueError):
        window_hours = 24
    window_hours = max(1, min(window_hours, 168))

    since = timezone.now() - timedelta(hours=window_hours)

    # Determine gateways to consider (prefer configured Devices, fall back to known statuses/messages)
    gateway_ids = set(Device.objects.values_list('gateway_id', flat=True).distinct())
    if not gateway_ids:
        gateway_ids = set(GatewayStatus.objects.values_list('gateway_id', flat=True).distinct())

    # Include gateways that have produced data recently even if they are not in Device/GatewayStatus
    recent_gateways = set(
        GatewayMessage.objects.filter(received_at__gte=since)
        .values_list('gateway_id', flat=True)
        .distinct()
    )
    gateway_ids |= recent_gateways

    # Count distinct hour buckets with data per gateway (approx up_hours)
    uptime_qs = (
        GatewayMessage.objects.filter(received_at__gte=since)
        .annotate(hour=TruncHour('received_at'))
        .values('gateway_id')
        .annotate(up_hours=Count('hour', distinct=True))
    )

    up_hours_by_gateway = {row['gateway_id']: int(row.get('up_hours') or 0) for row in uptime_qs}

    per_gateway = []
    total_percent = 0.0
    count = 0
    for gateway_id in sorted(gateway_ids):
        up_hours = int(up_hours_by_gateway.get(gateway_id, 0))
        if up_hours < 0:
            up_hours = 0
        if up_hours > window_hours:
            up_hours = window_hours
        percent = (float(up_hours) / float(window_hours)) * 100.0
        per_gateway.append(
            {
                'gateway_id': gateway_id,
                'up_hours': up_hours,
                'percent': round(percent, 2),
            }
        )
        total_percent += percent
        count += 1

    avg_percent = round((total_percent / count) if count else 0.0, 2)

    return Response(
        {
            'hours': window_hours,
            'avg_signal_strength_percent': avg_percent,
            'per_gateway': per_gateway,
            'computed_at': timezone.now().isoformat(),
        }
    )


@api_view(['GET'])
def dashboard_volume_trend(request):
    """GET /api/dashboard/volume-trend

    Returns total tank volume trend (aggregated across all tanks) in Mega Litres.

    Definition:
      - For each day, take the latest (last) reading that day per (gateway_id, channel),
        then sum volumes across all tanks.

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
    end_dt = timezone.make_aware(datetime.combine(today, time.max), tz)

    totals_by_day = {}
    try:
        vendor = getattr(connection, 'vendor', None)
        if vendor == 'mysql':
            # MySQL 8+ supports window functions; use them for an efficient per-tank daily snapshot.
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT day, COALESCE(SUM(volume_liters), 0) AS total_liters
                    FROM (
                        SELECT
                            DATE(timestamp) AS day,
                            gateway_id,
                            channel,
                            volume_liters,
                            ROW_NUMBER() OVER (
                                PARTITION BY DATE(timestamp), gateway_id, channel
                                ORDER BY timestamp DESC
                            ) AS rn
                        FROM calibrated_readings
                        WHERE timestamp >= %s AND timestamp <= %s
                          AND NOT (gateway_id = 'AZ805X1845U5C7DL' AND channel = 'I3')
                    ) t
                    WHERE rn = 1
                    GROUP BY day
                    ORDER BY day
                    """,
                    [start_dt, end_dt],
                )
                for day, total_liters in cursor.fetchall():
                    totals_by_day[day] = float(total_liters or 0.0)
        else:
            # ORM fallback (best-effort).
            base = (
                CalibratedReading.objects.filter(timestamp__gte=start_dt, timestamp__lte=end_dt)
                .exclude(gateway_id='AZ805X1845U5C7DL', channel='I3')
                .annotate(day=TruncDate('timestamp'))
            )

            last_volume_sub = (
                CalibratedReading.objects.filter(
                    gateway_id=OuterRef('gateway_id'),
                    channel=OuterRef('channel'),
                    timestamp__date=OuterRef('day'),
                )
                .order_by('-timestamp')
                .values('volume_liters')[:1]
            )

            per_tank_day = (
                base.values('day', 'gateway_id', 'channel')
                .annotate(last_volume=Subquery(last_volume_sub))
            )

            day_totals = (
                per_tank_day.values('day')
                .annotate(total_liters=Sum('last_volume'))
                .order_by('day')
            )

            for row in day_totals:
                totals_by_day[row['day']] = float(row.get('total_liters') or 0.0)
    except Exception:
        totals_by_day = {}

    results = []
    for i in range(days):
        d = start_date + timedelta(days=i)
        liters = float(totals_by_day.get(d, 0.0) or 0.0)
        # Subtract 10 ML offset for AZ805X1845U5C7DL AI2 calibration correction
        total_ml = (liters - 10_000_000) / 1_000_000.0
        results.append({'date': d.isoformat(), 'total_ml': round(total_ml, 3)})

    return Response({'days': results, 'computed_at': timezone.now().isoformat()})


@api_view(['GET'])
def alarms_summary(request):
    """GET /api/alarms/summary

    Aggregated alarm analytics used by the frontend /alarms charts.

    Query params:
      - days: integer (default 7, max 31)

    Notes:
      - "resolved" is treated as "acknowledged" (since we don't track a separate resolved state).
      - Lifecycle is computed per device so it sums to total devices.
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
    end_dt = timezone.make_aware(datetime.combine(today, time.max), tz)

    # -------------------- Distribution (events) --------------------
    window_qs = AlarmEvent.objects.filter(triggered_at__date__gte=start_date)
    level_alarm_count = window_qs.filter(event_type__in=[AlarmEvent.TYPE_INVERT, AlarmEvent.TYPE_FULL]).count()
    communication_error_count = window_qs.filter(event_type=AlarmEvent.TYPE_GATEWAY_OFFLINE).count()

    # -------------------- Lifecycle (devices) --------------------
    total_devices = Device.objects.count()

    triggered_device_ids = set(
        AlarmEvent.objects.filter(acknowledged=False)
        .values_list('device_id', flat=True)
        .distinct()
    )

    resolved_recent_device_ids = set(
        AlarmEvent.objects.filter(acknowledged_at__gte=start_dt)
        .exclude(device_id__in=triggered_device_ids)
        .values_list('device_id', flat=True)
        .distinct()
    )

    historical_device_ids = set(
        AlarmEvent.objects.exclude(device_id__in=triggered_device_ids)
        .exclude(device_id__in=resolved_recent_device_ids)
        .values_list('device_id', flat=True)
        .distinct()
    )

    monitoring_devices = total_devices - (
        len(triggered_device_ids) + len(resolved_recent_device_ids) + len(historical_device_ids)
    )
    if monitoring_devices < 0:
        monitoring_devices = 0

    # -------------------- Weekly trend (events) --------------------
    triggered_qs = (
        AlarmEvent.objects.filter(triggered_at__gte=start_dt, triggered_at__lte=end_dt)
        .annotate(day=TruncDate('triggered_at'))
        .values('day')
        .annotate(triggered=Count('id'))
        .order_by('day')
    )
    resolved_qs = (
        AlarmEvent.objects.filter(acknowledged_at__gte=start_dt, acknowledged_at__lte=end_dt)
        .annotate(day=TruncDate('acknowledged_at'))
        .values('day')
        .annotate(resolved=Count('id'))
        .order_by('day')
    )

    triggered_by_day = {row['day']: int(row.get('triggered') or 0) for row in triggered_qs}
    resolved_by_day = {row['day']: int(row.get('resolved') or 0) for row in resolved_qs}

    # How many alarms were already active at the start of the window?
    active_before = AlarmEvent.objects.filter(triggered_at__lt=start_dt).filter(
        Q(acknowledged_at__isnull=True) | Q(acknowledged_at__gte=start_dt)
    ).count()
    active_running = int(active_before or 0)

    weekday_labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    trend = []
    for i in range(days):
        d = start_date + timedelta(days=i)
        trig = int(triggered_by_day.get(d, 0))
        res = int(resolved_by_day.get(d, 0))
        active_running = max(0, active_running + trig - res)
        trend.append(
            {
                'date': d.isoformat(),
                'weekday': weekday_labels[d.weekday()],
                'triggered': trig,
                'resolved': res,
                'active': active_running,
            }
        )

    return Response(
        {
            'window_days': days,
            'start_date': start_date.isoformat(),
            'end_date': today.isoformat(),
            'distribution': {
                'communication_error': int(communication_error_count or 0),
                'level_alarm': int(level_alarm_count or 0),
            },
            'lifecycle': {
                'triggered_devices': len(triggered_device_ids),
                'resolved_recent_devices': len(resolved_recent_device_ids),
                'historical_devices': len(historical_device_ids),
                'monitoring_devices': int(monitoring_devices),
                'total_devices': int(total_devices),
            },
            'trend': trend,
            'computed_at': timezone.now().isoformat(),
        }
    )


# =============================================================================
# LoRaWAN Flow Meter Endpoints (Public - No Auth Required)
# =============================================================================

@api_view(['GET'])
@permission_classes([AllowAny])  # Public access
def flow_meter_devices(request):
    """List all LoRaWAN flow meter devices."""
    from .models import LoRaWANDevice, LoRaWANMessage
    import base64
    devices = LoRaWANDevice.objects.all().order_by('name')
    data = []
    for d in devices:
        # Get latest message for signal info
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
                # RHF3M485 status frame: 0x70XXYY on fPort 8 means bypass OFF
                # Modbus response (0x01 0x03 ...) means bypass is working
                if len(raw) >= 5 and raw[1] in (0x03, 0x04):
                    bypass_active = True
            except Exception:
                payload_hex = latest_msg.payload_hex
        data.append({
            'dev_eui': d.dev_eui,
            'name': d.name,
            'sensor_type': d.sensor_type,
            'location': d.location,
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


@api_view(['GET'])
@permission_classes([AllowAny])  # Public access
def flow_meter_readings_latest(request):
    """Get latest reading for each flow meter device."""
    from .models import LoRaWANDevice, FlowMeterReading
    from django.db.models import Max, Subquery, OuterRef
    
    # Get latest reading per device
    latest_ids = FlowMeterReading.objects.filter(
        device=OuterRef('device')
    ).order_by('-timestamp').values('id')[:1]
    
    readings = FlowMeterReading.objects.filter(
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
        for r in readings
    ]
    return Response(data)


@api_view(['GET'])
@permission_classes([AllowAny])  # Public access
def flow_meter_summary(request):
    """Summary stats for flow meter dashboard."""
    from .models import LoRaWANDevice, FlowMeterReading
    
    total_devices = LoRaWANDevice.objects.count()
    devices = LoRaWANDevice.objects.all()
    online = sum(1 for d in devices if d.is_online)
    offline = total_devices - online
    
    # Readings in last 24h
    yesterday = timezone.now() - timedelta(hours=24)
    readings_24h = FlowMeterReading.objects.filter(timestamp__gte=yesterday).count()
    
    return Response({
        'total_devices': total_devices,
        'online_devices': online,
        'offline_devices': offline,
        'total_readings_24h': readings_24h,
    })


@api_view(['GET'])
@permission_classes([AllowAny])  # Public access
def flow_meter_messages(request):
    """Raw LoRaWAN messages for debugging."""
    from .models import LoRaWANMessage
    
    limit = int(request.query_params.get('limit', 50))
    limit = min(limit, 200)  # Cap at 200
    
    messages = LoRaWANMessage.objects.all()[:limit]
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
        for m in messages
    ]
    return Response(data)
