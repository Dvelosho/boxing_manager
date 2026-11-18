from django.contrib import admin

from .models import (
    LedgerEntry,
    MonthlySettlement,
    Sponsor,
    SponsorOffer,
    SponsorshipContract,
)


@admin.register(LedgerEntry)
class LedgerEntryAdmin(admin.ModelAdmin):
    list_display = (
        "created_at",
        "manager",
        "gym",
        "kind",
        "amount",
        "description",
        "period_year",
        "period_month",
    )
    list_filter = ("kind", "period_year", "period_month")
    search_fields = (
        "description",
        "reference",
        "manager__username",
        "manager__display_name",
        "gym__nombre",
    )
    autocomplete_fields = ("manager", "gym", "boxer")
    readonly_fields = ("created_at",)
    date_hierarchy = "created_at"


@admin.register(MonthlySettlement)
class MonthlySettlementAdmin(admin.ModelAdmin):
    list_display = (
        "year",
        "month",
        "gym",
        "manager",
        "total_income",
        "total_expense",
        "net",
        "settled_at",
    )
    list_filter = ("year", "month")
    search_fields = ("gym__nombre", "manager__username", "manager__display_name")
    autocomplete_fields = ("manager", "gym")
    readonly_fields = ("settled_at",)


@admin.register(Sponsor)
class SponsorAdmin(admin.ModelAdmin):
    list_display = (
        "nombre",
        "tier",
        "monthly_chauch",
        "reputation_bonus",
        "min_gym_popularity",
        "duration_days",
        "activo",
    )
    list_filter = ("tier", "activo")
    search_fields = ("nombre", "descripcion")


class SponsorshipContractInline(admin.TabularInline):
    model = SponsorshipContract
    extra = 0
    fields = (
        "gym",
        "status",
        "monthly_chauch",
        "started_at",
        "ends_at",
    )
    readonly_fields = ("started_at",)
    show_change_link = True


@admin.register(SponsorOffer)
class SponsorOfferAdmin(admin.ModelAdmin):
    list_display = (
        "sponsor",
        "gym",
        "status",
        "monthly_chauch",
        "offered_at",
        "expires_at",
    )
    list_filter = ("status", "sponsor__tier")
    search_fields = ("sponsor__nombre", "gym__nombre")
    autocomplete_fields = ("gym", "sponsor", "boxer")
    readonly_fields = ("offered_at", "responded_at")


@admin.register(SponsorshipContract)
class SponsorshipContractAdmin(admin.ModelAdmin):
    list_display = (
        "sponsor",
        "gym",
        "status",
        "monthly_chauch",
        "reputation_bonus",
        "started_at",
        "ends_at",
    )
    list_filter = ("status", "sponsor__tier")
    search_fields = ("sponsor__nombre", "gym__nombre")
    autocomplete_fields = ("gym", "sponsor", "offer", "boxer")
    readonly_fields = ("cancelled_at",)
