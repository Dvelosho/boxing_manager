from django.contrib import admin

from .models import Match


@admin.register(Match)
class MatchAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "boxer_a",
        "boxer_b",
        "scheduled_date",
        "match_type",
        "status",
        "result_method",
        "winner",
        "score_a",
        "score_b",
        "chauch_awarded",
        "completed_at",
    )
    list_filter = ("status", "match_type", "result_method", "scheduled_date")
    search_fields = (
        "boxer_a__nombre",
        "boxer_a__apodo",
        "boxer_b__nombre",
        "boxer_b__apodo",
        "simulation_seed",
    )
    autocomplete_fields = ("boxer_a", "boxer_b", "winner")
    readonly_fields = ("created_at", "updated_at", "completed_at")
    date_hierarchy = "scheduled_date"
    fieldsets = (
        (
            "Bout",
            {
                "fields": (
                    "boxer_a",
                    "boxer_b",
                    "scheduled_date",
                    "match_type",
                    "rounds_scheduled",
                    "status",
                )
            },
        ),
        (
            "Resultado",
            {
                "fields": (
                    "winner",
                    "result_method",
                    "score_a",
                    "score_b",
                    "rounds_completed",
                    "chauch_awarded",
                    "completed_at",
                )
            },
        ),
        (
            "Simulación",
            {
                "fields": (
                    "simulation_seed",
                    "round_log",
                    "fight_stats",
                )
            },
        ),
        (
            "Instrucciones previas (stub)",
            {"fields": ("instructions_a", "instructions_b")},
        ),
        ("Meta", {"fields": ("created_at", "updated_at")}),
    )
