from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    fieldsets = DjangoUserAdmin.fieldsets + (
        (
            "Manager profile",
            {
                "fields": (
                    "display_name",
                    "country",
                    "timezone",
                    "terms_accepted",
                    "terms_accepted_at",
                    "balance",
                    "bio",
                )
            },
        ),
    )
    add_fieldsets = DjangoUserAdmin.add_fieldsets + (
        (
            "Manager profile",
            {
                "fields": (
                    "display_name",
                    "country",
                    "terms_accepted",
                    "email",
                )
            },
        ),
    )
    list_display = (
        "username",
        "display_name",
        "email",
        "country",
        "timezone",
        "terms_accepted",
        "balance",
        "is_staff",
    )
    list_filter = ("terms_accepted", "is_staff", "is_active")
    search_fields = ("username", "display_name", "email", "country")
    readonly_fields = ("terms_accepted_at",)
