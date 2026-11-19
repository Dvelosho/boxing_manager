"""
Boxer model — roster fighter with skills, physique, and status.

Capacity is enforced against the owning Gym (starter max 2). Technical skills
and JSON technique/combo flags are structured so later rounds can teach more
moves and drive pre-fight instructions without a fight UI in this phase.
"""

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

# ---------------------------------------------------------------------------
# Creation / skill rules
# ---------------------------------------------------------------------------
SKILL_MIN = 0
SKILL_MAX = 100
STAT_MIN = 0
STAT_MAX = 100
POPULARITY_MIN = 0
POPULARITY_MAX = 100
STARTER_BOXER_POPULARITY = 10

# New boxers start each core skill at this floor; the form spends the pool.
CREATION_SKILL_BASE = 20
CREATION_SKILL_POOL = 40

CORE_SKILL_FIELDS = (
    "jab",
    "cross",
    "hook",
    "uppercut",
    "defensa",
    "movimiento",
)

PHYSICAL_FIELDS = (
    "fuerza",
    "vitalidad",
    "velocidad",
    "agilidad",
)

STATUS_FIELDS = (
    "energia",
    "moral",
    "salud",
)

# Catalog stubs for later training / pre-fight instruction systems.
# Stored on the boxer as JSON slug lists (tecnicas_aprendidas / combos_aprendidos).
TECHNIQUE_CATALOG = (
    {"slug": "jab", "nombre": "Jab", "kind": "punch"},
    {"slug": "cross", "nombre": "Cross", "kind": "punch"},
    {"slug": "hook", "nombre": "Hook", "kind": "punch"},
    {"slug": "uppercut", "nombre": "Uppercut", "kind": "punch"},
    {"slug": "slip", "nombre": "Slip", "kind": "evasion"},
    {"slug": "roll", "nombre": "Roll", "kind": "evasion"},
    {"slug": "step_back", "nombre": "Step back", "kind": "evasion"},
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

skill_validators = [MinValueValidator(SKILL_MIN), MaxValueValidator(SKILL_MAX)]
stat_validators = [MinValueValidator(STAT_MIN), MaxValueValidator(STAT_MAX)]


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

PHYSICAL_ATTR_RANGES = {
    "fuerza": (35, 70),
    "vitalidad": (40, 75),
    "velocidad": (35, 75),
    "agilidad": (35, 75),
}


class Boxer(models.Model):
    """Pugilist belonging to a gym."""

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

    # --- Technical skills (0–100); more techniques via JSON flags below ---
    jab = models.PositiveSmallIntegerField(default=CREATION_SKILL_BASE, validators=skill_validators)
    cross = models.PositiveSmallIntegerField(default=CREATION_SKILL_BASE, validators=skill_validators)
    hook = models.PositiveSmallIntegerField(default=CREATION_SKILL_BASE, validators=skill_validators)
    uppercut = models.PositiveSmallIntegerField(
        default=CREATION_SKILL_BASE, validators=skill_validators
    )
    defensa = models.PositiveSmallIntegerField(
        default=CREATION_SKILL_BASE, validators=skill_validators
    )
    movimiento = models.PositiveSmallIntegerField(
        default=CREATION_SKILL_BASE, validators=skill_validators
    )
    # Learnable technique / combo slugs for later rounds (pre-fight instructions).
    tecnicas_aprendidas = models.JSONField(
        default=list,
        blank=True,
        help_text="List of technique slugs this boxer has learned (extensible).",
    )
    combos_aprendidos = models.JSONField(
        default=list,
        blank=True,
        help_text="List of combo slugs this boxer has learned (extensible).",
    )

    # --- Physical attributes (0–100) ---
    fuerza = models.PositiveSmallIntegerField(default=50, validators=stat_validators)
    vitalidad = models.PositiveSmallIntegerField(default=50, validators=stat_validators)
    velocidad = models.PositiveSmallIntegerField(default=50, validators=stat_validators)
    agilidad = models.PositiveSmallIntegerField(default=50, validators=stat_validators)

    # --- Status ---
    energia = models.PositiveSmallIntegerField(default=100, validators=stat_validators)
    moral = models.PositiveSmallIntegerField(default=100, validators=stat_validators)
    salud = models.PositiveSmallIntegerField(default=100, validators=stat_validators)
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
        validators=stat_validators,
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
        """Values for the profile radar chart (core techniques)."""
        return {field: getattr(self, field) for field in CORE_SKILL_FIELDS}

    def clean(self) -> None:
        super().clean()
        if not isinstance(self.tecnicas_aprendidas, list):
            raise ValidationError(
                {"tecnicas_aprendidas": "Must be a list of technique slugs."}
            )
        if not isinstance(self.combos_aprendidos, list):
            raise ValidationError(
                {"combos_aprendidos": "Must be a list of combo slugs."}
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
