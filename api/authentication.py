"""
Custom DRF authentication for viewer per-device session tokens.
Falls through to standard TokenAuthentication for regular/admin users.
"""

from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, TokenAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied


def enforce_billing_scope(request, user):
    """Billing-only credentials cannot be used against telemetry/admin APIs."""
    try:
        billing_only = user.profile.is_billing_only
    except Exception:
        billing_only = False
    allowed = (
        '/api/billing/', '/api/account/me', '/api/account/password', '/api/auth/logout',
    )
    if billing_only and not request.path.startswith(allowed):
        raise PermissionDenied('This account is restricted to billing management.')


class ViewerSessionAuthentication(BaseAuthentication):
    """
    Authenticate requests that carry a viewer per-device session token.

    Standard DRF TokenAuthentication runs first (in settings).
    This class handles the case where the token key belongs to a
    UserDeviceSession row instead of the built-in Token table.
    """

    keyword = b'token'

    def authenticate(self, request):
        auth = get_authorization_header(request).split()
        if not auth or auth[0].lower() != self.keyword:
            return None
        if len(auth) != 2:
            return None
        try:
            key = auth[1].decode()
        except UnicodeError:
            return None

        result = self._authenticate_credentials(key)
        if result:
            enforce_billing_scope(request, result[0])
        return result

    def _authenticate_credentials(self, key):
        from .models import UserDeviceSession

        try:
            session = (
                UserDeviceSession.objects
                .select_related('user')
                .get(token=key)
            )
        except UserDeviceSession.DoesNotExist:
            return None  # Not a viewer session token; let other backends handle it

        if not session.user.is_active:
            raise AuthenticationFailed('User account is disabled.')

        # Refresh last_active timestamp
        session.last_active = timezone.now()
        session.save(update_fields=['last_active'])

        return (session.user, session)

    def authenticate_header(self, request):
        return 'Token'


class BillingAwareTokenAuthentication(TokenAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result:
            enforce_billing_scope(request, result[0])
        return result
