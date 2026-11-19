"""
Match / fight domain — schedule, weekly cap, results, and fight logs.

Winner outcomes are skill-weighted via the simulation engine. Pre-fight
technique instructions are stubbed on the Match for a later milestone.
"""

from __future__ import annotations

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


class MatchType(models.TextChoices):
    AMISTOSO = "amistoso", "Amistoso"
    RANKING = "ranking", "Ranking"
    TITULO = "titulo", "Título"


class MatchStatus(models.TextChoices):
    PENDING = "pending", "Pendiente"
    COMPLETED = "completed", "Completado"


class ResultMethod(models.TextChoices):
    NONE = "", "—"
    KO = "ko", "KO"
    TKO = "tko", "TKO"
    DECISION = "decision", "Decisión"
    DRAW = "draw", "Empate"


# Default scheduled rounds by match type.
ROUNDS_BY_TYPE = {
    MatchType.AMISTOSO: 4,
    MatchType.RANKING: 8,
    MatchType.TITULO: 12,
}

STAT_MIN = 0
STAT_MAX = 100


class Match(models.Model):
    """
    A bout between two boxers on a scheduled calendar date.

    Managers may schedule at most one match per ISO week (enforced in clean /
    services). Fight event logs and aggregate stats live in JSON fields.
    """

    boxer_a = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.CASCADE,
        related_name="matches_as_a",
        help_text="Home / manager-owned boxer.",
    )
    boxer_b = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.CASCADE,
        related_name="matches_as_b",
        help_text="Opponent boxer.",
    )
    scheduled_date = models.DateField(
        help_text="Calendar date of the bout (drives the weekly cap).",
    )
    match_type = models.CharField(
        max_length=20,
        choices=MatchType.choices,
        default=MatchType.AMISTOSO,
    )
    status = models.CharField(
        max_length=20,
        choices=MatchStatus.choices,
        default=MatchStatus.PENDING,
    )
    rounds_scheduled = models.PositiveSmallIntegerField(
        default=4,
        validators=[MinValueValidator(1), MaxValueValidator(15)],
    )
    winner = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="matches_won",
    )
    result_method = models.CharField(
        max_length=20,
        choices=ResultMethod.choices,
        default=ResultMethod.NONE,
        blank=True,
    )
    score_a = models.PositiveSmallIntegerField(
        default=0,
        help_text="Rounds won / judge points for boxer A.",
    )
    score_b = models.PositiveSmallIntegerField(
        default=0,
        help_text="Rounds won / judge points for boxer B.",
    )
    rounds_completed = models.PositiveSmallIntegerField(default=0)

    # Deterministic simulation seed (string so admin/tests can set freely).
    simulation_seed = models.CharField(
        max_length=64,
        blank=True,
        default="",
        help_text="Seed for reproducible simulation. Empty → derived on simulate.",
    )

    # Per-round event log + aggregate punch/KD stats (filled on simulate).
    round_log = models.JSONField(
        default=list,
        blank=True,
        help_text="List of round dicts with events, HP/energy snapshots.",
    )
    fight_stats = models.JSONField(
        default=dict,
        blank=True,
        help_text="Aggregated fight stats (punches, knockdowns, damage).",
    )

    # Stub: pre-fight technique / combo instructions (later UI).
    instructions_a = models.JSONField(
        default=list,
        blank=True,
        help_text="Stub pre-fight instructions for boxer A (technique/combo slugs).",
    )
    instructions_b = models.JSONField(
        default=list,
        blank=True,
        help_text="Stub pre-fight instructions for boxer B (technique/combo slugs).",
    )

    chauch_awarded = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Chauch credited to the winner's manager (if any).",
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-scheduled_date", "-created_at"]
        verbose_name = "match"
        verbose_name_plural = "matches"
        indexes = [
            models.Index(fields=["scheduled_date"]),
            models.Index(fields=["status", "scheduled_date"]),
        ]

    def __str__(self) -> str:
        a = self.boxer_a.display_name if self.boxer_a_id else "?"
        b = self.boxer_b.display_name if self.boxer_b_id else "?"
        return f"{a} vs {b} ({self.scheduled_date})"

    @property
    def is_pending(self) -> bool:
        return self.status == MatchStatus.PENDING

    @property
    def is_completed(self) -> bool:
        return self.status == MatchStatus.COMPLETED

    @property
    def iso_year_week(self) -> tuple[int, int]:
        iso = self.scheduled_date.isocalendar()
        return int(iso.year), int(iso.week)

    def managers_involved(self) -> set[int]:
        """User PKs of managers who own either boxer (via gym)."""
        ids: set[int] = set()
        if self.boxer_a_id and self.boxer_a.gym_id:
            ids.add(self.boxer_a.gym.manager_id)
        if self.boxer_b_id and self.boxer_b.gym_id:
            ids.add(self.boxer_b.gym.manager_id)
        return ids

    def clean(self) -> None:
        super().clean()
        errors: dict[str, str] = {}

        if not isinstance(self.round_log, list):
            errors["round_log"] = "Must be a list of round payloads."
        if not isinstance(self.fight_stats, dict):
            errors["fight_stats"] = "Must be a dict of aggregate stats."
        if not isinstance(self.instructions_a, list):
            errors["instructions_a"] = "Must be a list of instruction slugs."
        if not isinstance(self.instructions_b, list):
            errors["instructions_b"] = "Must be a list of instruction slugs."

        if self.boxer_a_id and self.boxer_b_id and self.boxer_a_id == self.boxer_b_id:
            errors["boxer_b"] = "Un boxer no puede pelear contra sí mismo."

        if self.scheduled_date and self.boxer_a_id:
            # Ensure related gym/manager are available for the weekly check.
            boxer_a = self.boxer_a
            manager_id = boxer_a.gym.manager_id
            year, week = self.scheduled_date.isocalendar()[0], self.scheduled_date.isocalendar()[1]
            conflict = (
                Match.objects.filter(
                    Q(boxer_a__gym__manager_id=manager_id)
                    | Q(boxer_b__gym__manager_id=manager_id)
                )
                .exclude(pk=self.pk)
                .filter(scheduled_date__isnull=False)
            )
            for other in conflict.only("id", "scheduled_date"):
                oy, ow = other.scheduled_date.isocalendar()[0], other.scheduled_date.isocalendar()[1]
                if oy == year and ow == week:
                    errors["scheduled_date"] = (
                        "Ya tienes un combate programado en esta semana ISO "
                        f"({year}-W{week:02d}). Solo se permite uno por semana."
                    )
                    break

        if self.status == MatchStatus.COMPLETED:
            if self.result_method in (ResultMethod.NONE, ""):
                errors["result_method"] = "Un combate completado necesita método de resultado."
            if self.result_method == ResultMethod.DRAW and self.winner_id:
                errors["winner"] = "Un empate no debe tener ganador."
            if self.result_method not in (ResultMethod.DRAW, ResultMethod.NONE, "") and not self.winner_id:
                errors["winner"] = "Hace falta un ganador salvo en empate."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if not self.rounds_scheduled and self.match_type:
            self.rounds_scheduled = ROUNDS_BY_TYPE.get(self.match_type, 4)
        self.full_clean()
        return super().save(*args, **kwargs)

    def mark_completed(self) -> None:
        self.status = MatchStatus.COMPLETED
        if self.completed_at is None:
            self.completed_at = timezone.now()
