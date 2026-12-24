from rest_framework.permissions import BasePermission


class IsNotSuspended(BasePermission):
    """Deny access to suspended accounts."""

    message = 'Your account has been suspended. Please contact platform support.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and not user.is_suspended)


class IsRequester(IsNotSuspended):
    """Allow access only to non-suspended Requester accounts."""

    message = 'Requester role is required for this action.'

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == 'REQUESTER'


class IsDonor(IsNotSuspended):
    """Allow access only to non-suspended Donor accounts."""

    message = 'Donor role is required for this action.'

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == 'DONOR'


class IsBloodBank(IsNotSuspended):
    """Allow access only to non-suspended Blood Bank accounts."""

    message = 'Blood Bank role is required for this action.'

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == 'BLOOD_BANK'


class IsPlatformAdmin(IsNotSuspended):
    """Strict server-side permission check for Administrator accounts."""

    message = 'Administrator privileges are required.'

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == 'ADMIN'
