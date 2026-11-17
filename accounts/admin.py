from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    fieldsets = DjangoUserAdmin.fieldsets + (
        (
            "Manager profile",
            {"fields": ("display_name", "balance", "bio")},
        ),
    )
    list_display = (
        "username",
        "display_name",
        "email",
        "balance",
        "is_staff",
    )
    search_fields = ("username", "display_name", "email")
