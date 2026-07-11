"""
Admin-only API views for user management, MFA setup, etc.
"""
from __future__ import annotations

import hashlib
import secrets
import base64
import io
from datetime import timedelta

from django.conf import settings as django_settings
from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework.pagination import PageNumberPagination

import pyotp
import qrcode
import qrcode.image.svg

from .models import UserProfile, Device, AlarmEvent, GatewayStatus


# ==================== HELPERS ====================

def _is_admin_email(email: str) -> bool:
    """Check if email is in the admin allowlist."""
    allowlist = getattr(django_settings, 'ADMIN_EMAIL_ALLOWLIST', [])
    return (email or '').strip().lower() in [e.lower() for e in allowlist]


def _generate_temp_password(length: int = 12) -> str:
    """Generate a secure temporary password."""
    chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%'
    return ''.join(secrets.choice(chars) for _ in range(length))


def _hash_recovery_code(code: str) -> str:
    """Hash a recovery code for storage."""
    return hashlib.sha256(code.encode()).hexdigest()


def _generate_recovery_codes(count: int = 10) -> tuple[list[str], list[str]]:
    """Generate recovery codes. Returns (plain codes for display, hashed codes for storage)."""
    plain = []
    hashed = []
    for _ in range(count):
        code = '-'.join([secrets.token_hex(2).upper() for _ in range(3)])  # e.g., "AB12-CD34-EF56"
        plain.append(code)
        hashed.append(_hash_recovery_code(code))
    return plain, hashed


def _user_to_dict(user: User, include_sensitive: bool = False) -> dict:
    """Convert User + profile to dict for API responses."""
    try:
        profile = user.profile
        profile_data = {
            'entity_name': profile.entity_name or '',
            'contact': profile.contact or '',
            'location': profile.location or '',
            'representative': profile.representative or '',
            'address': profile.address or '',
            'must_change_password': profile.must_change_password,
            'admin_mfa_enabled': profile.admin_totp_enabled if user.is_staff else False,
        }
    except UserProfile.DoesNotExist:
        profile_data = {
            'entity_name': '',
            'contact': '',
            'location': '',
            'representative': '',
            'address': '',
            'must_change_password': False,
            'admin_mfa_enabled': False,
        }

    data = {
        'id': user.id,
        'email': user.email,
        'username': user.username,
        'first_name': user.first_name or '',
        'last_name': user.last_name or '',
        'is_active': user.is_active,
        'is_admin': user.is_staff or user.is_superuser,
        'date_joined': user.date_joined.isoformat() if user.date_joined else None,
        'last_login': user.last_login.isoformat() if user.last_login else None,
        **profile_data,
    }
    return data


class AdminUserPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


# ==================== ADMIN USER MANAGEMENT ====================

@api_view(['GET'])
@permission_classes([IsAdminUser])
def admin_list_users(request):
    """
    GET /api/admin/users
    List all users (paginated). Admin only.
    Query params: ?search=, ?role=admin|user, ?status=active|inactive
    """
    qs = User.objects.select_related('profile').order_by('-date_joined')

    # Search filter
    search = request.query_params.get('search', '').strip()
    if search:
        qs = qs.filter(
            models.Q(email__icontains=search) |
            models.Q(first_name__icontains=search) |
            models.Q(last_name__icontains=search) |
            models.Q(profile__entity_name__icontains=search)
        )

    # Role filter
    role = request.query_params.get('role', '').strip().lower()
    if role == 'admin':
        qs = qs.filter(is_staff=True)
    elif role == 'user':
        qs = qs.filter(is_staff=False)

    # Status filter
    status_filter = request.query_params.get('status', '').strip().lower()
    if status_filter == 'active':
        qs = qs.filter(is_active=True)
    elif status_filter == 'inactive':
        qs = qs.filter(is_active=False)

    paginator = AdminUserPagination()
    page = paginator.paginate_queryset(qs, request)
    results = [_user_to_dict(u) for u in page]

    return paginator.get_paginated_response(results)


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_create_user(request):
    """
    POST /api/admin/users
    Create a new user (admin only). Returns temporary password.
    """
    email = request.data.get('email', '').strip().lower()
    first_name = request.data.get('first_name', '').strip()
    last_name = request.data.get('last_name', '').strip()
    entity_name = request.data.get('entity_name', '').strip()
    contact = request.data.get('contact', '').strip()
    location = request.data.get('location', '').strip()
    representative = request.data.get('representative', '').strip() or f"{first_name} {last_name}".strip()
    address = request.data.get('address', '').strip()
    role = request.data.get('role', 'user').strip().lower()
    is_active = request.data.get('is_active', True)
    send_invite = request.data.get('send_invite_email', False)

    # Validation
    errors = {}
    if not email:
        errors['email'] = 'Email is required'
    elif User.objects.filter(email=email).exists():
        errors['email'] = 'A user with this email already exists'

    if role == 'admin' and not _is_admin_email(email):
        errors['role'] = f'Only allowlisted emails can be granted admin role'

    if errors:
        return Response({'errors': errors}, status=status.HTTP_400_BAD_REQUEST)

    # Generate temp password
    temp_password = _generate_temp_password()

    with transaction.atomic():
        user = User.objects.create_user(
            username=email,
            email=email,
            password=temp_password,
            first_name=first_name,
            last_name=last_name,
            is_active=is_active,
            is_staff=(role == 'admin'),
        )

        profile = UserProfile.objects.create(
            user=user,
            entity_name=entity_name or f"{first_name} {last_name}".strip() or email.split('@')[0],
            contact=contact,
            location=location,
            representative=representative,
            address=address,
            is_email_verified=True,  # Admin-created users don't need email verification
            must_change_password=True,  # Force password change on first login
        )

    # Send invite email if requested
    if send_invite and is_active:
        try:
            send_mail(
                subject='[Chirongo Cloud] Your Account Has Been Created',
                message=f'''Hello {first_name or email.split("@")[0]},

An account has been created for you on Chirongo Cloud.

Email: {email}
Temporary Password: {temp_password}

Please log in and change your password immediately.

Login URL: {getattr(django_settings, 'FRONTEND_URL', 'http://localhost:3000')}

Best regards,
Chirongo Cloud Team
''',
                from_email=django_settings.DEFAULT_FROM_EMAIL,
                recipient_list=[email],
                fail_silently=False,
            )
        except Exception as e:
            # Don't fail user creation if email fails
            pass

    return Response({
        'user': _user_to_dict(user),
        'temporary_password': temp_password,
        'message': 'User created successfully',
    }, status=status.HTTP_201_CREATED)


@api_view(['GET', 'PATCH', 'DELETE'])
@permission_classes([IsAdminUser])
def admin_user_detail(request, user_id: int):
    """
    GET/PATCH/DELETE /api/admin/users/<id>
    Get, update, or delete a user (admin only).
    """
    try:
        target_user = User.objects.select_related('profile').get(pk=user_id)
    except User.DoesNotExist:
        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(_user_to_dict(target_user))

    if request.method == 'DELETE':
        # Prevent self-deletion
        if target_user.id == request.user.id:
            return Response({'error': 'Cannot delete your own account'}, status=status.HTTP_400_BAD_REQUEST)
        # Prevent deleting admin users
        if target_user.is_staff:
            return Response({'error': 'Cannot delete admin users. Please demote to regular user first.'}, status=status.HTTP_400_BAD_REQUEST)
        target_user.delete()
        return Response({'detail': 'User deleted successfully'}, status=status.HTTP_200_OK)

    # PATCH - update user
    data = request.data

    # Update Django User fields
    if 'first_name' in data:
        target_user.first_name = data['first_name']
    if 'last_name' in data:
        target_user.last_name = data['last_name']
    if 'is_active' in data:
        # Prevent disabling admin users
        if target_user.is_staff and not data['is_active']:
            return Response({'error': 'Cannot disable admin users. Please demote to regular user first.'}, status=status.HTTP_400_BAD_REQUEST)
        target_user.is_active = data['is_active']
        # If deactivating, delete their token
        if not data['is_active']:
            Token.objects.filter(user=target_user).delete()

    # Role change
    if 'role' in data:
        new_role = data['role'].lower()
        if new_role == 'admin':
            if not _is_admin_email(target_user.email):
                return Response(
                    {'error': 'Only allowlisted emails can be granted admin role'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            target_user.is_staff = True
        elif new_role == 'user':
            # Prevent demoting yourself
            if target_user.id == request.user.id:
                return Response({'error': 'Cannot demote yourself'}, status=status.HTTP_400_BAD_REQUEST)
            target_user.is_staff = False

    target_user.save()

    # Update profile fields
    try:
        profile = target_user.profile
    except UserProfile.DoesNotExist:
        profile = UserProfile.objects.create(
            user=target_user,
            entity_name=target_user.email.split('@')[0],
            contact='',
            location='',
            representative=f"{target_user.first_name} {target_user.last_name}".strip(),
            address='',
        )

    if 'entity_name' in data:
        profile.entity_name = data['entity_name']
    if 'contact' in data:
        profile.contact = data['contact']
    if 'location' in data:
        profile.location = data['location']
    if 'representative' in data:
        profile.representative = data['representative']
    if 'address' in data:
        profile.address = data['address']
    if 'must_change_password' in data:
        profile.must_change_password = data['must_change_password']

    profile.save()

    return Response({
        'detail': 'User updated successfully',
        'user': _user_to_dict(target_user)
    })


@api_view(['POST'])
@permission_classes([IsAdminUser])
def admin_reset_password(request, user_id: int):
    """
    POST /api/admin/users/<id>/reset-password
    Reset a user's password to a temporary one. Invalidates existing tokens.
    """
    try:
        target_user = User.objects.select_related('profile').get(pk=user_id)
    except User.DoesNotExist:
        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

    send_email = request.data.get('send_email', False)
    temp_password = _generate_temp_password()

    with transaction.atomic():
        target_user.set_password(temp_password)
        target_user.save(update_fields=['password'])

        # Delete existing tokens (force re-login)
        Token.objects.filter(user=target_user).delete()

        # Set must_change_password
        try:
            profile = target_user.profile
            profile.must_change_password = True
            profile.save(update_fields=['must_change_password'])
        except UserProfile.DoesNotExist:
            pass

    if send_email:
        try:
            send_mail(
                subject='[Chirongo Cloud] Your Password Has Been Reset',
                message=f'''Hello {target_user.first_name or target_user.email.split("@")[0]},

Your password has been reset by an administrator.

New Temporary Password: {temp_password}

Please log in and change your password immediately.

Best regards,
Chirongo Cloud Team
''',
                from_email=django_settings.DEFAULT_FROM_EMAIL,
                recipient_list=[target_user.email],
                fail_silently=False,
            )
        except Exception:
            pass

    return Response({
        'user_id': target_user.id,
        'temp_password': temp_password,
        'must_change_password': True,
        'message': 'Password reset successfully',
    })


# ==================== ADMIN MFA (TOTP) ====================

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_mfa_setup(request):
    """
    POST /api/admin/mfa/setup
    Generate TOTP secret and QR code for admin MFA setup.
    Only for staff users who haven't enabled MFA yet.
    """
    user = request.user
    if not user.is_staff:
        return Response({'error': 'MFA is only available for admin users'}, status=status.HTTP_403_FORBIDDEN)

    try:
        profile = user.profile
    except UserProfile.DoesNotExist:
        return Response({'error': 'User profile not found'}, status=status.HTTP_400_BAD_REQUEST)

    if profile.admin_totp_enabled:
        return Response({'error': 'MFA is already enabled'}, status=status.HTTP_400_BAD_REQUEST)

    # Generate new TOTP secret
    secret = pyotp.random_base32()

    # Store secret temporarily (not enabled until verified)
    profile.admin_totp_secret = secret
    profile.save(update_fields=['admin_totp_secret'])

    # Generate OTP auth URL
    totp = pyotp.TOTP(secret)
    issuer = 'Chirongo Cloud'
    otpauth_url = totp.provisioning_uri(name=user.email, issuer_name=issuer)

    # Generate QR code as SVG
    qr = qrcode.QRCode(version=1, box_size=10, border=4)
    qr.add_data(otpauth_url)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgImage)
    buffer = io.BytesIO()
    img.save(buffer)
    qr_svg = buffer.getvalue().decode('utf-8')

    # Generate recovery codes
    plain_codes, hashed_codes = _generate_recovery_codes(10)
    profile.admin_recovery_codes = hashed_codes
    profile.save(update_fields=['admin_recovery_codes'])

    return Response({
        'secret_base32': secret,
        'otpauth_url': otpauth_url,
        'qr_svg': qr_svg,
        'recovery_codes': plain_codes,
        'message': 'MFA setup initiated. Verify a code to enable.',
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_mfa_enable(request):
    """
    POST /api/admin/mfa/enable
    Verify a TOTP code to enable MFA.
    """
    user = request.user
    if not user.is_staff:
        return Response({'error': 'MFA is only available for admin users'}, status=status.HTTP_403_FORBIDDEN)

    try:
        profile = user.profile
    except UserProfile.DoesNotExist:
        return Response({'error': 'User profile not found'}, status=status.HTTP_400_BAD_REQUEST)

    if profile.admin_totp_enabled:
        return Response({'error': 'MFA is already enabled'}, status=status.HTTP_400_BAD_REQUEST)

    if not profile.admin_totp_secret:
        return Response({'error': 'MFA setup not initiated. Call /api/admin/mfa/setup first.'}, status=status.HTTP_400_BAD_REQUEST)

    code = request.data.get('code', '').strip()
    if not code:
        return Response({'error': 'Verification code is required'}, status=status.HTTP_400_BAD_REQUEST)

    totp = pyotp.TOTP(profile.admin_totp_secret)
    if not totp.verify(code, valid_window=1):
        return Response({'error': 'Invalid verification code'}, status=status.HTTP_400_BAD_REQUEST)

    profile.admin_totp_enabled = True
    profile.save(update_fields=['admin_totp_enabled'])

    return Response({
        'mfa_enabled': True,
        'message': 'MFA has been enabled successfully',
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_mfa_disable(request):
    """
    POST /api/admin/mfa/disable
    Disable MFA (requires current password or recovery code).
    """
    user = request.user
    if not user.is_staff:
        return Response({'error': 'MFA is only available for admin users'}, status=status.HTTP_403_FORBIDDEN)

    try:
        profile = user.profile
    except UserProfile.DoesNotExist:
        return Response({'error': 'User profile not found'}, status=status.HTTP_400_BAD_REQUEST)

    if not profile.admin_totp_enabled:
        return Response({'error': 'MFA is not enabled'}, status=status.HTTP_400_BAD_REQUEST)

    # Require current password to disable MFA
    password = request.data.get('password', '')
    if not password or not user.check_password(password):
        return Response({'error': 'Current password is required to disable MFA'}, status=status.HTTP_400_BAD_REQUEST)

    profile.admin_totp_enabled = False
    profile.admin_totp_secret = None
    profile.admin_recovery_codes = []
    profile.save(update_fields=['admin_totp_enabled', 'admin_totp_secret', 'admin_recovery_codes'])

    return Response({
        'mfa_enabled': False,
        'message': 'MFA has been disabled',
    })


def verify_mfa_challenge(challenge_id: str, code: str = None, recovery_code: str = None) -> tuple[bool, User | None, str]:
    """
    Verify an MFA challenge.
    Returns (success, user, error_message).
    """
    cache_key = f'mfa_challenge:{challenge_id}'
    challenge_data = cache.get(cache_key)

    if not challenge_data:
        return False, None, 'Challenge expired or invalid'

    user_id = challenge_data.get('user_id')
    try:
        user = User.objects.select_related('profile').get(pk=user_id)
        profile = user.profile
    except (User.DoesNotExist, UserProfile.DoesNotExist):
        return False, None, 'User not found'

    if not profile.admin_totp_enabled or not profile.admin_totp_secret:
        return False, None, 'MFA not configured'

    # Try TOTP code
    if code:
        totp = pyotp.TOTP(profile.admin_totp_secret)
        if totp.verify(code, valid_window=1):
            cache.delete(cache_key)
            return True, user, ''

    # Try recovery code
    if recovery_code:
        hashed = _hash_recovery_code(recovery_code.upper().strip())
        if hashed in profile.admin_recovery_codes:
            # Remove used recovery code
            profile.admin_recovery_codes = [c for c in profile.admin_recovery_codes if c != hashed]
            profile.save(update_fields=['admin_recovery_codes'])
            cache.delete(cache_key)
            return True, user, ''

    return False, None, 'Invalid code'


@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_dashboard_stats(request):
    """
    GET /api/admin/stats
    Returns dashboard statistics for admin panel.
    """
    now = timezone.now()
    last_month = now - timedelta(days=30)
    
    # Total users count (global)
    total_users = User.objects.count()
    new_users_count = User.objects.filter(date_joined__gte=last_month).count()
    
    # Total devices (all devices in system)
    total_devices = Device.objects.count()
    new_devices_count = Device.objects.filter(created_at__gte=last_month).count()
    
    # Active alarms (all in system) - alarms that are not acknowledged
    active_alarms = AlarmEvent.objects.filter(acknowledged=False).count()
    
    # Get recent users (last 5)
    recent_users = User.objects.order_by('-date_joined')[:5].values(
        'id', 'username', 'email', 'first_name', 'last_name', 'date_joined', 'is_staff'
    )
    
    # Get recent alarms (last 5)
    recent_alarms = AlarmEvent.objects.select_related('device').order_by('-triggered_at')[:5].values(
        'id', 'device__name', 'device__gateway_id', 'event_type', 'acknowledged', 'triggered_at', 'acknowledged_at'
    )
    
    # User distribution by staff status (simplified)
    user_distribution = {
        'admin': User.objects.filter(is_staff=True).count(),
        'regular': User.objects.filter(is_staff=False).count(),
    }
    
    return Response({
        'total_users': total_users,
        'new_users': new_users_count,
        'total_projects': total_devices,  # Using devices as projects
        'new_projects': new_devices_count,
        'total_devices': total_devices,
        'active_alarms': active_alarms,
        'recent_users': list(recent_users),
        'recent_alarms': list(recent_alarms),
        'user_distribution': user_distribution,
    })

from django.db import models
