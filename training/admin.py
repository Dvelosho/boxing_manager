from django.contrib import admin

from .models import DailyPlan, TrainingSession, WeeklyPlan


class TrainingSessionInline(admin.TabularInline):
    model = TrainingSession
    extra = 0
    fields = (
        "session_type",
        "start_time",
        "end_time",
        "intensity",
        "focus_skill",
        "energy_cost",
        "injury_risk_pct",
        "learning_rate_multiplier",
        "status",
    )
    readonly_fields = ("energy_cost", "injury_risk_pct", "learning_rate_multiplier")


class DailyPlanInline(admin.TabularInline):
    model = DailyPlan
    extra = 0
    show_change_link = True
    fields = ("date", "resolved_at", "overtraining_flag")
    readonly_fields = ("resolved_at",)


@admin.register(WeeklyPlan)
class WeeklyPlanAdmin(admin.ModelAdmin):
    list_display = ("boxer", "week_start", "updated_at")
    list_filter = ("week_start",)
    search_fields = ("boxer__nombre", "boxer__apodo")
    inlines = [DailyPlanInline]


@admin.register(DailyPlan)
class DailyPlanAdmin(admin.ModelAdmin):
    list_display = ("date", "boxer_name", "resolved_at", "overtraining_flag")
    list_filter = ("resolved_at", "overtraining_flag", "date")
    search_fields = ("weekly_plan__boxer__nombre",)
    inlines = [TrainingSessionInline]

    @admin.display(description="Boxer")
    def boxer_name(self, obj: DailyPlan) -> str:
        return str(obj.weekly_plan.boxer)


@admin.register(TrainingSession)
class TrainingSessionAdmin(admin.ModelAdmin):
    list_display = (
        "session_type",
        "date_display",
        "start_time",
        "end_time",
        "intensity",
        "energy_cost",
        "status",
    )
    list_filter = ("session_type", "intensity", "status")
    search_fields = ("daily_plan__weekly_plan__boxer__nombre", "focus_skill")
    readonly_fields = ("expected_impacts", "applied_at", "created_at")

    @admin.display(description="Date")
    def date_display(self, obj: TrainingSession):
        return obj.daily_plan.date
