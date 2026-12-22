import logging

from rest_framework.exceptions import APIException
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


logger = logging.getLogger(__name__)


class RequestProtectionUnavailable(APIException):
    status_code = 503
    default_detail = 'Request protection is temporarily unavailable. Please try again shortly.'
    default_code = 'service_unavailable'


class FailClosedCacheMixin:
    def get_ident(self, request):
        # X-Forwarded-For is client-controlled; use the address our gateway vouches for.
        from accounts.auth_limits import client_address
        return client_address(request)

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            # Never bypass a failed distributed limit or expose connection details.
            logger.warning('Shared request throttling is temporarily unavailable.')
            raise RequestProtectionUnavailable() from None


class FailClosedAnonRateThrottle(FailClosedCacheMixin, AnonRateThrottle):
    pass


class FailClosedUserRateThrottle(FailClosedCacheMixin, UserRateThrottle):
    pass
