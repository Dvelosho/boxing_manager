"""
Economy domain — Chauch currency, ledger, monthly settlement, sponsors.

Currency name: **Chauch** (manager ``User.balance`` is denominated in Chauch).
Gyms keep a ledger of income/expense lines; balances settle onto the manager.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

# ---------------------------------------------------------------------------
# Currency
# ---------------------------------------------------------------------------
CURRENCY_NAME = "Chauch"
CURRENCY_CODE = "CH"
STARTER_MANAGER_CHAUCH = Decimal("5000.00")

# Popularity bounds (gym + boxer) — used for sponsorship gating.
POPULARITY_MIN = 0
POPULARITY_MAX = 100
STARTER_GYM_POPULARITY = 15
STARTER_BOXER_POPULARITY = 10

# Monthly expense baselines (Chauch).
BOXER_BASE_SALARY = Decimal("150.00")
GYM_BASE_MAINTENANCE = Decimal("80.00")
FACILITY_MAINTENANCE = Decimal("25.00")
EQUIPMENT_STUB_COST = Decimal("40.00")  # stub until equipment app sells gear

# Fight / prize stubs (callable from matches later).
DEFAULT_FIGHT_WIN_PRIZE = Decimal("300.00")
DEFAULT_EVENT_PRIZE = Decimal("500.00")


class TransactionKind(models.TextChoices):
    FIGHT_WIN = "fight_win", "Victoria de combate"
    SPONSORSHIP = "sponsorship", "Patrocinio"
    PRIZE = "prize", "Premio"
    SALARY = "salary", "Salario"
    MAINTENANCE = "maintenance", "Mantenimiento"
    EQUIPMENT = "equipment", "Equipamiento"
    STARTER = "starter", "Capital inicial"
    ADJUSTMENT = "adjustment", "Ajuste"


class SponsorTier(models.TextChoices):
    LOCAL = "local", "Local"
    REGIONAL = "regional", "Regional"
    NATIONAL = "national", "Nacional"
    GLOBAL = "global", "Global"


# Tier catalog: min combined popularity, monthly Chauch, reputation, duration.
SPONSOR_TIER_CONFIG = {
    SponsorTier.LOCAL: {
        "min_popularity": 10,
        "monthly_chauch": Decimal("200.00"),
        "reputation_bonus": 1,
        "duration_days": 30,
        "brand": "Barrio Punch",
    },
    SponsorTier.REGIONAL: {
        "min_popularity": 35,
        "monthly_chauch": Decimal("550.00"),
        "reputation_bonus": 3,
        "duration_days": 60,
        "brand": "Ring Regional Co.",
    },
    SponsorTier.NATIONAL: {
        "min_popularity": 60,
        "monthly_chauch": Decimal("1200.00"),
        "reputation_bonus": 6,
        "duration_days": 90,
        "brand": "Nación Guantes",
    },
    SponsorTier.GLOBAL: {
        "min_popularity": 85,
        "monthly_chauch": Decimal("2500.00"),
        "reputation_bonus": 12,
        "duration_days": 120,
        "brand": "World Chauch Sports",
    },
}


class OfferStatus(models.TextChoices):
    PENDING = "pending", "Pendiente"
    ACCEPTED = "accepted", "Aceptada"
    DECLINED = "declined", "Rechazada"
    EXPIRED = "expired", "Expirada"


class ContractStatus(models.TextChoices):
    ACTIVE = "active", "Activo"
    EXPIRED = "expired", "Expirado"
    CANCELLED = "cancelled", "Cancelado"


class LedgerEntry(models.Model):
    """Single Chauch movement on a manager (optionally scoped to a gym/boxer)."""

    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="ledger_entries",
    )
    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ledger_entries",
    )
    boxer = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ledger_entries",
    )
    kind = models.CharField(max_length=20, choices=TransactionKind.choices)
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        help_text="Positive = income, negative = expense (Chauch).",
    )
    description = models.CharField(max_length=255)
    reference = models.CharField(
        max_length=120,
        blank=True,
        db_index=True,
        help_text="Idempotency key (e.g. settle:2026-11:salary:gym:3).",
    )
    period_year = models.PositiveSmallIntegerField(null=True, blank=True)
    period_month = models.PositiveSmallIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "ledger entry"
        verbose_name_plural = "ledger entries"
        constraints = [
            models.UniqueConstraint(
                fields=["reference"],
                condition=~models.Q(reference=""),
                name="uniq_ledger_reference_when_set",
            ),
        ]

    def __str__(self) -> str:
        sign = "+" if self.amount >= 0 else ""
        return f"{self.kind} {sign}{self.amount} {CURRENCY_NAME}"

    @property
    def is_income(self) -> bool:
        return self.amount >= 0


class MonthlySettlement(models.Model):
    """Idempotent monthly balance run for one gym."""

    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="monthly_settlements",
    )
    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.CASCADE,
        related_name="monthly_settlements",
    )
    year = models.PositiveSmallIntegerField()
    month = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(12)]
    )
    total_income = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_expense = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    net = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    notes = models.TextField(blank=True)
    settled_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-year", "-month", "gym__nombre"]
        verbose_name = "monthly settlement"
        verbose_name_plural = "monthly settlements"
        constraints = [
            models.UniqueConstraint(
                fields=["gym", "year", "month"],
                name="uniq_gym_monthly_settlement",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.gym} {self.year}-{self.month:02d} net={self.net}"


class Sponsor(models.Model):
    """Sponsor brand / tier catalog entry."""

    nombre = models.CharField(max_length=120)
    tier = models.CharField(max_length=20, choices=SponsorTier.choices)
    descripcion = models.CharField(max_length=280, blank=True)
    monthly_chauch = models.DecimalField(max_digits=12, decimal_places=2)
    reputation_bonus = models.PositiveSmallIntegerField(
        default=1,
        help_text="Popularity points granted to the gym while the contract is active.",
    )
    min_gym_popularity = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(POPULARITY_MIN), MaxValueValidator(POPULARITY_MAX)],
    )
    min_boxer_popularity = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(POPULARITY_MIN), MaxValueValidator(POPULARITY_MAX)],
        help_text="0 = gym-level deal; otherwise requires a boxer at this floor.",
    )
    duration_days = models.PositiveSmallIntegerField(default=30)
    activo = models.BooleanField(default=True)

    class Meta:
        ordering = ["tier", "nombre"]
        verbose_name = "sponsor"
        verbose_name_plural = "sponsors"

    def __str__(self) -> str:
        return f"{self.nombre} ({self.get_tier_display()})"


class SponsorOffer(models.Model):
    """Time-limited sponsorship offer presented to a gym."""

    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.CASCADE,
        related_name="sponsor_offers",
    )
    sponsor = models.ForeignKey(
        Sponsor,
        on_delete=models.CASCADE,
        related_name="offers",
    )
    boxer = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sponsor_offers",
        help_text="Optional boxer the offer is attached to.",
    )
    status = models.CharField(
        max_length=20,
        choices=OfferStatus.choices,
        default=OfferStatus.PENDING,
    )
    monthly_chauch = models.DecimalField(max_digits=12, decimal_places=2)
    reputation_bonus = models.PositiveSmallIntegerField(default=1)
    duration_days = models.PositiveSmallIntegerField(default=30)
    offered_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-offered_at"]
        verbose_name = "sponsor offer"
        verbose_name_plural = "sponsor offers"

    def __str__(self) -> str:
        return f"{self.sponsor.nombre} → {self.gym.nombre} [{self.status}]"

    @property
    def is_open(self) -> bool:
        return (
            self.status == OfferStatus.PENDING
            and self.expires_at > timezone.now()
        )


class SponsorshipContract(models.Model):
    """Accepted, time-limited sponsorship contract."""

    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.CASCADE,
        related_name="sponsorship_contracts",
    )
    sponsor = models.ForeignKey(
        Sponsor,
        on_delete=models.CASCADE,
        related_name="contracts",
    )
    offer = models.OneToOneField(
        SponsorOffer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contract",
    )
    boxer = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sponsorship_contracts",
    )
    status = models.CharField(
        max_length=20,
        choices=ContractStatus.choices,
        default=ContractStatus.ACTIVE,
    )
    monthly_chauch = models.DecimalField(max_digits=12, decimal_places=2)
    reputation_bonus = models.PositiveSmallIntegerField(default=1)
    started_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]
        verbose_name = "sponsorship contract"
        verbose_name_plural = "sponsorship contracts"

    def __str__(self) -> str:
        return f"{self.sponsor.nombre} @ {self.gym.nombre} [{self.status}]"

    @property
    def is_active(self) -> bool:
        now = timezone.now()
        return (
            self.status == ContractStatus.ACTIVE
            and self.started_at <= now < self.ends_at
        )
