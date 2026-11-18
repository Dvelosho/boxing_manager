"""
Training schedule models — weekly / daily plans and timed sessions.

Sessions are planned by the manager as from–to windows. Expected skill
impact is stored on each session and applied by the rest-at-21:00 resolver
(see ``training.services.resolve_rest_at_21``).
"""

from __future__ import annotations

from datetime import timedelta

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class SessionType(models.TextChoices):
    TECNICA = "tecnica", "Técnica"
    FISICO = "fisico", "Físico"
    SPARRING = "sparring", "Sparring"
    DESCANSO = "descanso", "Descanso"


class Intensity(models.TextChoices):
    LOW = "low", "Baja"
    MEDIUM = "medium", "Media"
    HIGH = "high", "Alta"


class SessionStatus(models.TextChoices):
    PLANNED = "planned", "Planificada"
    APPLIED = "applied", "Aplicada"
    SKIPPED = "skipped", "Omitida"


class WeeklyPlan(models.Model):
    """ISO-week training plan for one boxer (week_start = Monday)."""

    boxer = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.CASCADE,
        related_name="weekly_plans",
    )
    week_start = models.DateField(
        help_text="Monday of the planned ISO week.",
    )
    notes = models.CharField(max_length=280, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-week_start"]
        verbose_name = "weekly plan"
        verbose_name_plural = "weekly plans"
        constraints = [
            models.UniqueConstraint(
                fields=["boxer", "week_start"],
                name="uniq_weekly_plan_boxer_week",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.boxer} · week {self.week_start}"

    def clean(self) -> None:
        super().clean()
        if self.week_start and self.week_start.weekday() != 0:
            raise ValidationError(
                {"week_start": "week_start must be a Monday (ISO week)."}
            )


class DailyPlan(models.Model):
    """One calendar day inside a weekly plan (day divided into session parts)."""

    weekly_plan = models.ForeignKey(
        WeeklyPlan,
        on_delete=models.CASCADE,
        related_name="days",
    )
    date = models.DateField()
    resolved_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When rest-at-21:00 applied this day's planned sessions.",
    )
    overtraining_flag = models.BooleanField(
        default=False,
        help_text="Set when planning detects overtraining risk for this day.",
    )

    class Meta:
        ordering = ["date"]
        verbose_name = "daily plan"
        verbose_name_plural = "daily plans"
        constraints = [
            models.UniqueConstraint(
                fields=["weekly_plan", "date"],
                name="uniq_daily_plan_week_date",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.weekly_plan.boxer} · {self.date}"

    @property
    def is_resolved(self) -> bool:
        return self.resolved_at is not None

    def clean(self) -> None:
        super().clean()
        if self.weekly_plan_id and self.date:
            week_start = self.weekly_plan.week_start
            week_end = week_start + timedelta(days=6)
            if not (week_start <= self.date <= week_end):
                raise ValidationError(
                    {"date": "Daily plan date must fall inside the weekly plan."}
                )


class TrainingSession(models.Model):
    """
    Timed training window on a day.

    ``learning_rate_multiplier`` is a placeholder until gym-equipment formulas
    exist — keep it at 1.0 unless a caller explicitly stubs a value.
    """

    daily_plan = models.ForeignKey(
        DailyPlan,
        on_delete=models.CASCADE,
        related_name="sessions",
    )
    session_type = models.CharField(max_length=20, choices=SessionType.choices)
    start_time = models.TimeField(help_text="Window start (local manager day).")
    end_time = models.TimeField(help_text="Window end (local manager day).")
    intensity = models.CharField(
        max_length=10,
        choices=Intensity.choices,
        default=Intensity.MEDIUM,
    )
    # Focus targets — skill attrs or technique/combo slugs for técnica.
    focus_skill = models.CharField(
        max_length=40,
        blank=True,
        help_text="Core skill or physical attr to train (jab, fuerza, …).",
    )
    focus_technique_slug = models.CharField(
        max_length=40,
        blank=True,
        help_text="Technique catalog slug for skill/technique training.",
    )
    focus_combo_slug = models.CharField(
        max_length=40,
        blank=True,
        help_text="Combo catalog slug for skill/technique training.",
    )
    part_index = models.PositiveSmallIntegerField(
        default=0,
        help_text="Order of this part within the day.",
    )
    energy_cost = models.PositiveSmallIntegerField(
        default=0,
        validators=[MaxValueValidator(100)],
    )
    # TODO(gym-equipment): replace stub multiplier with equipment-derived formula.
    learning_rate_multiplier = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=1,
        validators=[MinValueValidator(0)],
        help_text=(
            "Placeholder learning-rate multiplier (default 1.00). "
            "TODO: derive from gym equipment / facilities — do not invent formulas."
        ),
    )
    injury_risk_pct = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Chance (0–100) of injury when this session is resolved.",
    )
    expected_impacts = models.JSONField(
        default=dict,
        blank=True,
        help_text="Preview of skill/status deltas applied at rest-at-21:00.",
    )
    cooldown_minutes = models.PositiveSmallIntegerField(
        default=0,
        help_text="Required rest after this session before the next non-rest block.",
    )
    status = models.CharField(
        max_length=20,
        choices=SessionStatus.choices,
        default=SessionStatus.PLANNED,
    )
    applied_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["daily_plan__date", "start_time", "part_index", "id"]
        verbose_name = "training session"
        verbose_name_plural = "training sessions"

    def __str__(self) -> str:
        return (
            f"{self.get_session_type_display()} "
            f"{self.start_time}-{self.end_time} ({self.daily_plan.date})"
        )

    @property
    def boxer(self):
        return self.daily_plan.weekly_plan.boxer

    def clean(self) -> None:
        super().clean()
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValidationError(
                {"end_time": "end_time must be after start_time."}
            )
        if self.session_type == SessionType.DESCANSO:
            return
        if self.session_type == SessionType.TECNICA:
            if not (
                self.focus_skill
                or self.focus_technique_slug
                or self.focus_combo_slug
            ):
                raise ValidationError(
                    {
                        "focus_skill": (
                            "Técnica sessions need a skill, technique, or combo focus."
                        )
                    }
                )
        elif self.session_type == SessionType.FISICO and not self.focus_skill:
            raise ValidationError(
                {"focus_skill": "Físico sessions need a physical focus (e.g. fuerza)."}
            )
