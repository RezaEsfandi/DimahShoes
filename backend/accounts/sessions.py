"""Browser sessions.

The refresh token never reaches JavaScript: it lives in an HttpOnly cookie that
is only sent to the authentication endpoints. The short-lived access token is
returned in the body and is kept in memory by both front ends.
"""
from datetime import timedelta
from urllib.parse import urlsplit

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .auth_limits import client_address, require_rate
from .serializers import UserSerializer

COOKIE_PATH = '/api/v1/auth/'
CUSTOMER, ADMIN = 'customer', 'admin'
COOKIE_NAMES = {CUSTOMER: 'dimah_session', ADMIN: 'dimah_staff_session'}


def lifetime(audience):
    return (timedelta(hours=settings.ADMIN_SESSION_HOURS) if audience == ADMIN
            else settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'])


def issue(user, audience):
    refresh = RefreshToken.for_user(user)
    refresh['aud_kind'] = audience
    refresh.set_exp(lifetime=lifetime(audience))
    return refresh


def attach(response, refresh, audience):
    response.set_cookie(
        COOKIE_NAMES[audience], str(refresh), max_age=int(lifetime(audience).total_seconds()),
        path=COOKIE_PATH, httponly=True, samesite='Strict', secure=settings.SESSION_COOKIE_SECURE,
    )
    response['Cache-Control'] = 'no-store'
    return response


def detach(response, audience):
    response.delete_cookie(COOKIE_NAMES[audience], path=COOKIE_PATH, samesite='Strict')
    response['Cache-Control'] = 'no-store'
    return response


def staff_payload(user):
    return {'id': user.id, 'name': user.full_name or user.mobile, 'email': user.email,
            'role': 'admin' if user.is_superuser else 'staff'}


class TrustedOrigin(permissions.BasePermission):
    """Cookie-authenticated endpoints only answer our own pages.

    Browsers attach Origin to every POST, so a missing header is refused too.
    """
    message = 'Untrusted origin.'

    def has_permission(self, request, view):
        origin = request.headers.get('Origin', '')
        parts = urlsplit(origin)
        if parts.scheme not in {'http', 'https'} or not parts.netloc:
            return False
        return origin in {*settings.CORS_ALLOWED_ORIGINS, *settings.CSRF_TRUSTED_ORIGINS}


class SessionView(APIView):
    audience = CUSTOMER
    authentication_classes = []
    permission_classes = [TrustedOrigin]
    throttle_classes = []

    def expired(self):
        return detach(Response({'detail': 'Session expired.'}, status=401), self.audience)


class RefreshSessionView(SessionView):
    """Exchange the cookie for a new access token and rotate the cookie."""

    def post(self, request):
        require_rate('session-refresh', client_address(request), settings.AUTH_REFRESH_IP_LIMIT, 600)
        raw = request.COOKIES.get(COOKIE_NAMES[self.audience])
        if not raw:
            return self.expired()
        try:
            with transaction.atomic():
                token = RefreshToken(raw)
                if token.get('aud_kind') != self.audience:
                    return self.expired()
                user = get_user_model().objects.filter(pk=token['user_id'], is_active=True).first()
                if user is None or (self.audience == ADMIN and not user.is_staff):
                    return self.expired()
                if token.get(settings.SIMPLE_JWT['REVOKE_TOKEN_CLAIM']) != password_stamp(user):
                    return self.expired()
                _, fresh = token.blacklist()
                if not fresh:
                    return self.expired()
                rotated = issue(user, self.audience)
        except TokenError:
            return self.expired()
        profile = staff_payload(user) if self.audience == ADMIN else UserSerializer(user, context={'request': request}).data
        return attach(Response({'access': str(rotated.access_token), 'user': profile}), rotated, self.audience)


class LogoutView(SessionView):
    """Revoke the cookie even when the access token has already expired."""

    def post(self, request):
        raw = request.COOKIES.get(COOKIE_NAMES[self.audience])
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except TokenError:
                pass
        return detach(Response({'message': 'Logged out'}), self.audience)


def password_stamp(user):
    from rest_framework_simplejwt.utils import get_md5_hash_password
    return get_md5_hash_password(user.password)
