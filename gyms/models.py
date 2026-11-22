"""
Gym owned by a manager (User).

Starter gyms begin small (capacity 2) with lean staff slots and upgrade hooks
so capacity / training quality can grow via purchases or time later.
"""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

# ---------------------------------------------------------------------------
# Starter gym rules / upgrade scaffolding
# ---------------------------------------------------------------------------
STARTER_CAPACITY = 2
STARTER_RESOURCES = 50
STARTER_TRAINING_QUALITY = 1
STARTER_GYM_POPULARITY = 15
POPULARITY_MIN = 0
POPULARITY_MAX = 100
STARTER_FACILITIES = (
    ("ring", "Ring básico"),
    ("bags", "Sacos de golpeo"),
    ("locker", "Vestuario"),
)

# Catalog of upgrades the shop will sell later (stub CTAs for now).
UPGRADE_CATALOG = (
    {
        "code": "capacity_plus_1",
        "nombre": "Ampliar capacidad (+1 boxer)",
        "raises_capacity": 1,
        "raises_training_quality": 0,
        "coming_soon": True,
    },
    {
        "code": "training_quality_1",
        "nombre": "Mejorar calidad de entrenamiento",
        "raises_capacity": 0,
        "raises_training_quality": 1,
        "coming_soon": True,
    },
    {
        "code": "facility_weights",
        "nombre": "Sala de pesas",
        "raises_capacity": 0,
        "raises_training_quality": 1,
        "coming_soon": True,
    },
)


class Gym(models.Model):
    """Gimnasio managed by a User (manager)."""

    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="gyms",
        help_text="Manager that owns this gym.",
    )
    nombre = models.CharField(max_length=150)
    ubicacion = models.CharField(
        max_length=200,
        blank=True,
        help_text="City / location of the gym.",
    )
    descripcion = models.CharField(
        max_length=280,
        blank=True,
        help_text="Short public description of the gym.",
    )
    logo = models.ImageField(
        upload_to="gym_logos/",
        blank=True,
        null=True,
        help_text="Optional gym logo / avatar.",
    )
    nivel = models.PositiveSmallIntegerField(
        default=1,
        help_text="Gym level (progression).",
    )
    recursos = models.PositiveIntegerField(
        default=0,
        help_text="Available gym resources / facility points.",
    )
    capacidad_maxima = models.PositiveSmallIntegerField(
        default=STARTER_CAPACITY,
        help_text="Max boxers this gym may roster (starter = 2; upgradable).",
    )
    calidad_entrenamiento = models.PositiveSmallIntegerField(
        default=STARTER_TRAINING_QUALITY,
        help_text="Training quality score; raised by upgrades later.",
    )
    # Body staff (cuerpo técnico) — lean nullable name slots for now.
    kinesiologo = models.CharField(
        max_length=120,
        blank=True,
        help_text="Kinesiologist name (empty = slot vacant).",
    )
    nutricionista = models.CharField(
        max_length=120,
        blank=True,
        help_text="Nutritionist name (empty = slot vacant).",
    )
    # Upgrade scaffolding — shop / time systems can bump these later.
    upgrade_capacity_level = models.PositiveSmallIntegerField(
        default=0,
        help_text="How many capacity upgrades have been applied.",
    )
    upgrade_training_level = models.PositiveSmallIntegerField(
        default=0,
        help_text="How many training-quality upgrades have been applied.",
    )
    popularidad = models.PositiveSmallIntegerField(
        default=STARTER_GYM_POPULARITY,
        validators=[MinValueValidator(POPULARITY_MIN), MaxValueValidator(POPULARITY_MAX)],
        help_text="Gym popularity 0–100 (gates sponsorship offers).",
    )
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "gym"
        verbose_name_plural = "gyms"

    def __str__(self) -> str:
        return self.nombre

    @property
    def active_boxer_count(self) -> int:
        # Prefer annotation when present (queryset), else hit DB.
        annotated = getattr(self, "annotated_active_boxers", None)
        if annotated is not None:
            return annotated
        return self.boxers.filter(activo=True).count()

    @property
    def roster_count(self) -> int:
        annotated = getattr(self, "annotated_boxers", None)
        if annotated is not None:
            return annotated
        return self.boxers.count()

    @property
    def slots_remaining(self) -> int:
        # Soft-deleted (activo=False) boxers free a roster slot.
        return max(0, self.capacidad_maxima - self.active_boxer_count)

    @property
    def is_at_capacity(self) -> bool:
        return self.active_boxer_count >= self.capacidad_maxima

    @property
    def has_kinesiologo(self) -> bool:
        return bool(self.kinesiologo.strip())

    @property
    def has_nutricionista(self) -> bool:
        return bool(self.nutricionista.strip())

    def can_add_boxer(self) -> bool:
        """Whether another active boxer may join under capacity rules."""
        return not self.is_at_capacity

    def apply_capacity_upgrade(self, amount: int = 1) -> None:
        """Hook for shop/time systems to raise max roster size."""
        if amount < 1:
            raise ValidationError("Capacity upgrade amount must be positive.")
        self.capacidad_maxima = self.capacidad_maxima + amount
        self.upgrade_capacity_level = self.upgrade_capacity_level + 1

    def apply_training_upgrade(self, amount: int = 1) -> None:
        """Hook for shop/time systems to raise training quality."""
        if amount < 1:
            raise ValidationError("Training upgrade amount must be positive.")
        self.calidad_entrenamiento = self.calidad_entrenamiento + amount
        self.upgrade_training_level = self.upgrade_training_level + 1
        self.nivel = max(self.nivel, 1 + self.upgrade_training_level)

    def seed_starter_facilities(self) -> list["GymFacility"]:
        """Create default installations for a brand-new starter gym."""
        created = []
        for codigo, nombre in STARTER_FACILITIES:
            facility, was_created = GymFacility.objects.get_or_create(
                gym=self,
                codigo=codigo,
                defaults={"nombre": nombre, "nivel": 1},
            )
            if was_created:
                created.append(facility)
        return created


class GymFacility(models.Model):
    """Installation / facility belonging to a gym (ring, bags, etc.)."""

    gym = models.ForeignKey(
        Gym,
        on_delete=models.CASCADE,
        related_name="facilities",
    )
    codigo = models.SlugField(max_length=40)
    nombre = models.CharField(max_length=120)
    nivel = models.PositiveSmallIntegerField(default=1)
    activa = models.BooleanField(default=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "gym facility"
        verbose_name_plural = "gym facilities"
        constraints = [
            models.UniqueConstraint(
                fields=["gym", "codigo"],
                name="uniq_gym_facility_codigo",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.nombre} ({self.gym.nombre})"
