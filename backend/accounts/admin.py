from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import PasswordResetToken, RequesterProfile, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('email', 'full_name', 'role', 'city', 'is_suspended', 'is_active', 'created_at')
    list_filter = ('role', 'is_suspended', 'is_active', 'state')
    search_fields = ('email', 'full_name', 'city')
    ordering = ('-created_at',)
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Profile', {'fields': ('full_name', 'role', 'phone', 'state', 'district', 'city')}),
        ('Moderation & Permissions', {'fields': ('is_active', 'is_suspended', 'suspension_reason', 'is_staff', 'is_superuser')}),
    )
    add_fieldsets = (
        (None, {'classes': ('wide',), 'fields': ('email', 'full_name', 'role', 'password1', 'password2')}),
    )


admin.site.register(RequesterProfile)
admin.site.register(PasswordResetToken)
