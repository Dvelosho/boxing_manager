"""
Boxer model — hierarchical stats, style, and gym roster membership.

Stats are layered:
  1. Primary (1–100): fuerza, agilidad, vitalidad
  2. Derived (1–100): daño, defensa, resistencia, velocidad, tenacidad,
     equilibrio, iniciativa
  3. Style: postura_combate + habilidades_especiales (combos / defensas)

Capacity is enforced against the owning Gym (starter max 2).
"""

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

# ---------------------------------------------------------------------------
# Creation / stat rules
# ---------------------------------------------------------------------------
STAT_MIN = 1
STAT_MAX = 100
POPULARITY_MIN = 0
POPULARITY_MAX = 100
STARTER_BOXER_POPULARITY = 10

# New boxers start each primary at this floor; the form spends the pool.
CREATION_PRIMARY_BASE = 35
CREATION_PRIMARY_POOL = 30

# Backwards-compatible aliases used by older creation / test helpers.
CREATION_SKILL_BASE = CREATION_PRIMARY_BASE
CREATION_SKILL_POOL = CREATION_PRIMARY_POOL

PRIMARY_FIELDS = (
    "fuerza",
    "agilidad",
    "vitalidad",
)

DERIVED_FIELDS = (
    "daño",
    "defensa",
    "resistencia",
    "velocidad",
    "tenacidad",
    "equilibrio",
    "iniciativa",
)

# Trainable numeric attrs (primary + derived). Replaces legacy CORE_SKILL_FIELDS.
CORE_SKILL_FIELDS = DERIVED_FIELDS
PHYSICAL_FIELDS = PRIMARY_FIELDS
ALL_STAT_FIELDS = PRIMARY_FIELDS + DERIVED_FIELDS

STATUS_FIELDS = (
    "energia",
    "moral",
    "salud",
)

# Catalog stubs for later training / pre-fight instruction systems.
# Seeded into habilidades_especiales on create / data migration.
TECHNIQUE_CATALOG = (
    {"slug": "jab", "nombre": "Jab", "kind": "punch"},
    {"slug": "cross", "nombre": "Cross", "kind": "punch"},
    {"slug": "hook", "nombre": "Hook", "kind": "punch"},
    {"slug": "uppercut", "nombre": "Uppercut", "kind": "punch"},
    {"slug": "slip", "nombre": "Slip", "kind": "evasion"},
    {"slug": "roll", "nombre": "Roll", "kind": "evasion"},
    {"slug": "step_back", "nombre": "Step back", "kind": "evasion"},
    {"slug": "block", "nombre": "Block", "kind": "defense"},
    {"slug": "parry", "nombre": "Parry", "kind": "defense"},
    {"slug": "clinch", "nombre": "Clinch", "kind": "defense"},
)

COMBO_CATALOG = (
    {
        "slug": "double_jab_hook",
        "nombre": "Doble jab + hook",
        "steps": ["jab", "jab", "hook"],
    },
    {
        "slug": "jab_cross_evasion_hook",
        "nombre": "Jab + cross + evasión + hook",
        "steps": ["jab", "cross", "slip", "hook"],
    },
    {
        "slug": "double_jab_evasion_hook",
        "nombre": "Doble jab + evasión + hook",
        "steps": ["jab", "jab", "slip", "hook"],
    },
)

DEFENSE_KIND_SLUGS = frozenset(
    entry["slug"]
    for entry in TECHNIQUE_CATALOG
    if entry["kind"] in ("evasion", "defense")
)

stat_validators = [MinValueValidator(STAT_MIN), MaxValueValidator(STAT_MAX)]


def empty_habilidades_especiales() -> dict:
    """Default JSON shape for combos + defense / technique unlocks."""
    return {"combos": [], "defensas": [], "tecnicas": []}


def clamp_stat(value: int | float, *, default: int = 50) -> int:
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        n = default
    return max(STAT_MIN, min(STAT_MAX, n))


def derive_stats_from_primary(
    fuerza: int, agilidad: int, vitalidad: int
) -> dict[str, int]:
    """Seed derived 1–100 stats from the three primaries (creation / migration)."""
    f, a, v = clamp_stat(fuerza), clamp_stat(agilidad), clamp_stat(vitalidad)
    return {
        "daño": clamp_stat(0.70 * f + 0.30 * a),
        "defensa": clamp_stat(0.45 * a + 0.35 * v + 0.20 * f),
        "resistencia": clamp_stat(0.80 * v + 0.20 * f),
        "velocidad": clamp_stat(0.65 * a + 0.35 * f),
        "tenacidad": clamp_stat(0.70 * v + 0.30 * f),
        "equilibrio": clamp_stat(0.75 * a + 0.25 * v),
        "iniciativa": clamp_stat(0.55 * a + 0.45 * f),
    }


class WeightCategory(models.TextChoices):
    MOSCA = "mosca", "Mosca"
    GALLO = "gallo", "Gallo"
    PLUMA = "pluma", "Pluma"
    LIGERO = "ligero", "Ligero"
    SUPERLIGERO = "superligero", "Superligero"
    WELTER = "welter", "Welter"
    MEDIO = "medio", "Medio"
    SEMIPESADO = "semipesado", "Semipesado"
    PESADO = "pesado", "Pesado"


class ActivityState(models.TextChoices):
    RESTING = "resting", "Descansando"
    TRAINING = "training", "Entrenando"
    INJURED = "injured", "Lesionado"


class PosturaCombate(models.TextChoices):
    ORTODOXA = "ortodoxa", "Ortodoxa"
    ZURDA = "zurda", "Zurda"
    AGACHADA = "agachada", "Agachada (Peek-a-boo)"


# Sensible physique ranges used when randomizing a new boxer by category.
# (age_lo, age_hi), (peso_kg), (estatura_cm), (alcance_cm)
WEIGHT_CATEGORY_PHYSIQUE = {
    WeightCategory.MOSCA: ((18, 26), (48, 51), (155, 165), (155, 168)),
    WeightCategory.GALLO: ((18, 27), (52, 55), (160, 170), (160, 173)),
    WeightCategory.PLUMA: ((18, 28), (56, 59), (165, 175), (165, 178)),
    WeightCategory.LIGERO: ((18, 28), (60, 63), (168, 178), (170, 182)),
    WeightCategory.SUPERLIGERO: ((18, 29), (64, 66), (170, 180), (172, 185)),
    WeightCategory.WELTER: ((18, 30), (67, 69), (172, 182), (175, 188)),
    WeightCategory.MEDIO: ((19, 32), (70, 75), (175, 185), (178, 190)),
    WeightCategory.SEMIPESADO: ((20, 33), (76, 81), (178, 188), (180, 195)),
    WeightCategory.PESADO: ((20, 34), (91, 110), (185, 198), (188, 205)),
}

# Narrow bands around creation base; create flow then spends the primary pool.
PHYSICAL_ATTR_RANGES = {
    "fuerza": (CREATION_PRIMARY_BASE, CREATION_PRIMARY_BASE),
    "vitalidad": (CREATION_PRIMARY_BASE, CREATION_PRIMARY_BASE),
    "agilidad": (CREATION_PRIMARY_BASE, CREATION_PRIMARY_BASE),
}


class Boxer(models.Model):
    """Pugilist belonging to a gym — hierarchical stats + combat style."""

    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.CASCADE,
        related_name="boxers",
        help_text="Gym this boxer belongs to.",
    )
    # --- Basics ---
    nombre = models.CharField(max_length=150)
    apodo = models.CharField(
        max_length=80,
        blank=True,
        help_text="Nickname (optional).",
    )
    edad = models.PositiveSmallIntegerField(
        default=20,
        validators=[MinValueValidator(16), MaxValueValidator(50)],
    )
    peso = models.DecimalField(
        max_digits=5,
        decimal_places=1,
        default=70,
        help_text="Weight in kilograms.",
        validators=[MinValueValidator(40), MaxValueValidator(150)],
    )
    estatura = models.PositiveSmallIntegerField(
        default=175,
        help_text="Height in centimeters.",
        validators=[MinValueValidator(140), MaxValueValidator(220)],
    )
    alcance = models.PositiveSmallIntegerField(
        default=180,
        help_text="Reach in centimeters.",
        validators=[MinValueValidator(140), MaxValueValidator(230)],
    )
    categoria_peso = models.CharField(
        max_length=20,
        choices=WeightCategory.choices,
        default=WeightCategory.LIGERO,
    )
    foto = models.ImageField(
        upload_to="boxer_photos/",
        blank=True,
        null=True,
        help_text="Optional boxer photo / avatar.",
    )

    # --- 1. Primary stats (1–100) ---
    fuerza = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Primary: raw power (1–100).",
    )
    agilidad = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Primary: footwork and reflexes (1–100).",
    )
    vitalidad = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Primary: durability / recovery base (1–100).",
    )

    # --- 2. Derived combat stats (1–100); seeded from primary, then trainable ---
    daño = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: damage output (1–100).",
    )
    defensa = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: defensive skill (1–100).",
    )
    resistencia = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: stamina over rounds (1–100).",
    )
    velocidad = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: hand/foot speed (1–100).",
    )
    tenacidad = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: chin / willpower (1–100).",
    )
    equilibrio = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: balance and recovery after hits (1–100).",
    )
    iniciativa = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: first-move / ring control (1–100).",
    )

    # --- 3. Style ---
    postura_combate = models.CharField(
        max_length=20,
        choices=PosturaCombate.choices,
        default=PosturaCombate.ORTODOXA,
        help_text="Combat stance: Ortodoxa, Zurda, or Agachada (Peek-a-boo).",
    )
    habilidades_especiales = models.JSONField(
        default=empty_habilidades_especiales,
        blank=True,
        help_text=(
            "Special skills JSON: {combos: [...], defensas: [...], tecnicas: [...]}."
        ),
    )

    # --- Status ---
    energia = models.PositiveSmallIntegerField(
        default=100,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    moral = models.PositiveSmallIntegerField(
        default=100,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    salud = models.PositiveSmallIntegerField(
        default=100,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    estado = models.CharField(
        max_length=20,
        choices=ActivityState.choices,
        default=ActivityState.RESTING,
        help_text="Current activity state for the profile.",
    )

    # --- Training progress (stub until training loop exists) ---
    entrenamiento_sesiones = models.PositiveIntegerField(
        default=0,
        help_text="Completed training sessions (stub counter).",
    )
    entrenamiento_progreso = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Simple 0–100 training progress stub.",
    )
    ultimo_entrenamiento = models.DateTimeField(null=True, blank=True)

    popularidad = models.PositiveSmallIntegerField(
        default=STARTER_BOXER_POPULARITY,
        validators=[MinValueValidator(POPULARITY_MIN), MaxValueValidator(POPULARITY_MAX)],
        help_text="Boxer popularity 0–100 (affects salaries and sponsorship gating).",
    )

    # Fight record (updated by the matches simulation engine).
    victorias = models.PositiveIntegerField(default=0)
    derrotas = models.PositiveIntegerField(default=0)
    empates = models.PositiveIntegerField(default=0)

    activo = models.BooleanField(
        default=True,
        help_text="Whether the boxer is active on the roster.",
    )
    fecha_alta = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "boxer"
        verbose_name_plural = "boxers"

    def __str__(self) -> str:
        if self.apodo:
            return f"{self.nombre} «{self.apodo}»"
        return self.nombre

    @property
    def display_name(self) -> str:
        return str(self)

    @property
    def record_display(self) -> str:
        return f"{self.victorias}-{self.derrotas}-{self.empates}"

    @property
    def skill_radar(self) -> dict[str, int]:
        """Values for the profile radar chart (derived combat stats)."""
        return {field: getattr(self, field) for field in DERIVED_FIELDS}

    @property
    def primary_stats(self) -> dict[str, int]:
        return {field: getattr(self, field) for field in PRIMARY_FIELDS}

    @property
    def tecnicas_aprendidas(self) -> list:
        """Compat shim for training / matches until Step 2+."""
        data = self.habilidades_especiales or {}
        return list(data.get("tecnicas") or [])

    @tecnicas_aprendidas.setter
    def tecnicas_aprendidas(self, value: list) -> None:
        data = dict(self.habilidades_especiales or empty_habilidades_especiales())
        data["tecnicas"] = list(value or [])
        self.habilidades_especiales = data

    @property
    def combos_aprendidos(self) -> list:
        """Compat shim for training / matches until Step 2+."""
        data = self.habilidades_especiales or {}
        return list(data.get("combos") or [])

    @combos_aprendidos.setter
    def combos_aprendidos(self, value: list) -> None:
        data = dict(self.habilidades_especiales or empty_habilidades_especiales())
        data["combos"] = list(value or [])
        self.habilidades_especiales = data

    def known_defensas(self) -> list:
        data = self.habilidades_especiales or {}
        return list(data.get("defensas") or [])

    def clean(self) -> None:
        super().clean()
        hab = self.habilidades_especiales
        if hab is None:
            self.habilidades_especiales = empty_habilidades_especiales()
            hab = self.habilidades_especiales
        if not isinstance(hab, dict):
            raise ValidationError(
                {
                    "habilidades_especiales": (
                        "Must be an object with combos / defensas / tecnicas lists."
                    )
                }
            )
        for key in ("combos", "defensas", "tecnicas"):
            if key in hab and not isinstance(hab[key], list):
                raise ValidationError(
                    {f"habilidades_especiales": f"«{key}» must be a list of slugs."}
                )
        if self.gym_id is None:
            return
        # Existing boxers keep their slot; only block new joins over capacity.
        if self.pk is None and not self.gym.can_add_boxer():
            raise ValidationError(
                {
                    "gym": (
                        f"El gimnasio «{self.gym.nombre}» está al máximo "
                        f"({self.gym.capacidad_maxima} boxers). "
                        "Amplía la capacidad con una mejora."
                    )
                }
            )

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)
