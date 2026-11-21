"""
Boxer model — hierarchical stats, style, and gym roster membership.

Stats are layered:
  1. Primary (1–100): fuerza, agilidad, vitalidad
  2. Derived (1–100): daño, defensa, velocidad, equilibrio, resistencia
  3. Style: postura_actual / guardia_actual FKs + golpes_preferidos M2M
     + habilidades_especiales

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

# Secondary / derived combat stats only (tenacidad + iniciativa removed).
DERIVED_FIELDS = (
    "daño",
    "defensa",
    "velocidad",
    "equilibrio",
    "resistencia",
)

# Derived attrs that gain via nivel_entrenamiento_* (capped by primaries).
TRAINABLE_DERIVED_FIELDS = (
    "daño",
    "velocidad",
    "resistencia",
    "defensa",
    "equilibrio",
)

# attr → Boxer field holding the training additive.
TRAINING_LEVEL_FIELDS = {
    "daño": "nivel_entrenamiento_daño",
    "velocidad": "nivel_entrenamiento_velocidad",
    "resistencia": "nivel_entrenamiento_resistencia",
    "defensa": "nivel_entrenamiento_defensa",
    "equilibrio": "nivel_entrenamiento_equilibrio",
}

# Max training additive ≈ this fraction of the primary-weighted base.
TRAINING_LEVEL_CAP_RATIO = 0.40

# Trainable numeric attrs (primary + derived). Replaces legacy CORE_SKILL_FIELDS.
CORE_SKILL_FIELDS = DERIVED_FIELDS
PHYSICAL_FIELDS = PRIMARY_FIELDS
ALL_STAT_FIELDS = PRIMARY_FIELDS + DERIVED_FIELDS

STATUS_FIELDS = (
    "energia",
    "moral",
    "salud",
)

# ---------------------------------------------------------------------------
# Technique / combo catalogs
#
# Seeded into habilidades_especiales on create / data migration.
# Each punch / combo carries ``costo_energia`` (integer). JSON entries in
# habilidades_especiales may be either a slug string or an object::
#
#   "jab"
#   {"slug": "jab", "costo_energia": 2}
#
# When omitted on an object, the catalog default is used.
# ---------------------------------------------------------------------------
TECHNIQUE_CATALOG = (
    {"slug": "jab", "nombre": "Jab", "kind": "punch", "costo_energia": 2},
    {"slug": "cross", "nombre": "Cross", "kind": "punch", "costo_energia": 3},
    {"slug": "hook", "nombre": "Hook", "kind": "punch", "costo_energia": 4},
    {"slug": "uppercut", "nombre": "Uppercut", "kind": "punch", "costo_energia": 5},
    {"slug": "slip", "nombre": "Slip", "kind": "evasion", "costo_energia": 3},
    {"slug": "roll", "nombre": "Roll", "kind": "evasion", "costo_energia": 4},
    {"slug": "step_back", "nombre": "Step back", "kind": "evasion", "costo_energia": 2},
    {"slug": "block", "nombre": "Block", "kind": "defense", "costo_energia": 2},
    {"slug": "parry", "nombre": "Parry", "kind": "defense", "costo_energia": 3},
    {"slug": "clinch", "nombre": "Clinch", "kind": "defense", "costo_energia": 4},
)

COMBO_CATALOG = (
    {
        "slug": "double_jab_hook",
        "nombre": "Doble jab + hook",
        "steps": ["jab", "jab", "hook"],
        "costo_energia": 8,
    },
    {
        "slug": "jab_cross_evasion_hook",
        "nombre": "Jab + cross + evasión + hook",
        "steps": ["jab", "cross", "slip", "hook"],
        "costo_energia": 12,
    },
    {
        "slug": "double_jab_evasion_hook",
        "nombre": "Doble jab + evasión + hook",
        "steps": ["jab", "jab", "slip", "hook"],
        "costo_energia": 11,
    },
)

_TECH_BY_SLUG = {t["slug"]: t for t in TECHNIQUE_CATALOG}
_COMBO_BY_SLUG = {c["slug"]: c for c in COMBO_CATALOG}

DEFENSE_KIND_SLUGS = frozenset(
    entry["slug"]
    for entry in TECHNIQUE_CATALOG
    if entry["kind"] in ("evasion", "defense")
)

stat_validators = [MinValueValidator(STAT_MIN), MaxValueValidator(STAT_MAX)]


def empty_habilidades_especiales() -> dict:
    """
    Default JSON shape for combos + defense / technique unlocks.

    Lists may hold slug strings or ``{slug, costo_energia?}`` objects.
    """
    return {"combos": [], "defensas": [], "tecnicas": []}


def habilidad_entry_slug(entry) -> str:
    """Normalize a habilidades_especiales list item to its slug."""
    if isinstance(entry, dict):
        return str(entry.get("slug") or "")
    return str(entry or "")


def catalog_costo_energia(slug: str, *, kind_bucket: str = "tecnicas") -> int | None:
    """Lookup default energy cost from technique / combo catalogs."""
    if kind_bucket == "combos":
        entry = _COMBO_BY_SLUG.get(slug)
    else:
        entry = _TECH_BY_SLUG.get(slug)
    if not entry:
        return None
    return int(entry.get("costo_energia", 0))


def normalize_habilidad_entry(
    entry,
    *,
    kind_bucket: str = "tecnicas",
) -> dict:
    """
    Return ``{slug, costo_energia}`` for a JSON list item.

    Accepts a bare slug string or a dict with optional ``costo_energia`` override.
    """
    if isinstance(entry, dict):
        slug = str(entry.get("slug") or "")
        if "costo_energia" in entry and entry["costo_energia"] is not None:
            try:
                cost = int(entry["costo_energia"])
            except (TypeError, ValueError):
                cost = catalog_costo_energia(slug, kind_bucket=kind_bucket) or 0
        else:
            cost = catalog_costo_energia(slug, kind_bucket=kind_bucket) or 0
        return {"slug": slug, "costo_energia": cost}
    slug = str(entry or "")
    return {
        "slug": slug,
        "costo_energia": catalog_costo_energia(slug, kind_bucket=kind_bucket) or 0,
    }


def seed_habilidad_entry(slug: str, *, kind_bucket: str = "tecnicas") -> dict:
    """Default seeded object form with catalog ``costo_energia``."""
    return normalize_habilidad_entry(slug, kind_bucket=kind_bucket)


def clamp_stat(value: int | float, *, default: int = 50) -> int:
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        n = default
    return max(STAT_MIN, min(STAT_MAX, n))


def primary_weighted_base(attr: str, fuerza: int, agilidad: int, vitalidad: int) -> float:
    """Primary-only component of a derived formula (before training additive)."""
    f, a, v = float(fuerza), float(agilidad), float(vitalidad)
    if attr == "daño":
        return f * 1.0
    if attr == "defensa":
        return f * 0.5 + v * 0.5
    if attr == "velocidad":
        return a * 1.0
    if attr == "equilibrio":
        return a * 0.5
    if attr == "resistencia":
        return v * 1.0
    raise ValueError(f"Unknown derived attr: {attr}")


def training_level_cap_for(
    attr: str, fuerza: int, agilidad: int, vitalidad: int
) -> int:
    """
    Cap for nivel_entrenamiento_* dictated by governing primaries.

    Cap ≈ TRAINING_LEVEL_CAP_RATIO × primary-weighted base (floored at 0).
    """
    if attr not in TRAINABLE_DERIVED_FIELDS:
        return 0
    base = primary_weighted_base(attr, fuerza, agilidad, vitalidad)
    return max(0, int(round(base * TRAINING_LEVEL_CAP_RATIO)))


def derive_stats_from_primary(
    fuerza: int,
    agilidad: int,
    vitalidad: int,
    *,
    nivel_daño: int = 0,
    nivel_velocidad: int = 0,
    nivel_resistencia: int = 0,
    nivel_defensa: int = 0,
    nivel_equilibrio: int = 0,
) -> dict[str, int]:
    """
    Compute derived 1–100 stats (Daniel’s formulas + optional training additives).

    Same math as ``Boxer.calcular_atributos_derivados`` (pure / creation helper).
    """
    f, a, v = clamp_stat(fuerza), clamp_stat(agilidad), clamp_stat(vitalidad)
    daño = clamp_stat(primary_weighted_base("daño", f, a, v) + nivel_daño)
    defensa = clamp_stat(primary_weighted_base("defensa", f, a, v) + nivel_defensa)
    velocidad = clamp_stat(
        primary_weighted_base("velocidad", f, a, v) + nivel_velocidad
    )
    equilibrio = clamp_stat(
        primary_weighted_base("equilibrio", f, a, v) + nivel_equilibrio
    )
    resistencia = clamp_stat(
        primary_weighted_base("resistencia", f, a, v) + nivel_resistencia
    )
    return {
        "daño": daño,
        "defensa": defensa,
        "velocidad": velocidad,
        "equilibrio": equilibrio,
        "resistencia": resistencia,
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
    """Legacy CharField values — map to Postura catalog nombres (PASO 3)."""

    ORTODOXA = "ortodoxa", "Ortodoxa"
    ZURDA = "zurda", "Zurda"
    AGACHADA = "agachada", "Agachada"


class GuardiaPreferida(models.TextChoices):
    """Legacy CharField values — map to Guardia catalog (ortodoxa→Clásica)."""

    ORTODOXA = "ortodoxa", "Ortodoxa"
    ALTA = "alta", "Alta"
    PHILLY_SHELL = "philly_shell", "Philly Shell"
    PEEK_A_BOO = "peek_a_boo", "Peek-a-Boo"


# Legacy slug → catalog ``nombre`` (data migration + create helpers).
POSTURA_SLUG_TO_NOMBRE = {
    PosturaCombate.ORTODOXA: "Ortodoxa",
    PosturaCombate.ZURDA: "Zurda",
    PosturaCombate.AGACHADA: "Agachada",
}
GUARDIA_SLUG_TO_NOMBRE = {
    GuardiaPreferida.ORTODOXA: "Clásica",
    GuardiaPreferida.ALTA: "Alta",
    GuardiaPreferida.PHILLY_SHELL: "Philly Shell",
    GuardiaPreferida.PEEK_A_BOO: "Peek-a-Boo",
}
MAX_GOLPES_PREFERIDOS = 2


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
    velocidad = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: hand/foot speed (1–100).",
    )
    equilibrio = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: balance and recovery after hits (1–100).",
    )
    resistencia = models.PositiveSmallIntegerField(
        default=CREATION_PRIMARY_BASE,
        validators=stat_validators,
        help_text="Derived: stamina over rounds (1–100).",
    )

    # --- Training additives for trainable derived (capped by primaries) ---
    nivel_entrenamiento_daño = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(STAT_MAX)],
        help_text="Training additive for daño (capped by fuerza).",
    )
    nivel_entrenamiento_velocidad = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(STAT_MAX)],
        help_text="Training additive for velocidad (capped by agilidad).",
    )
    nivel_entrenamiento_resistencia = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(STAT_MAX)],
        help_text="Training additive for resistencia (capped by vitalidad).",
    )
    nivel_entrenamiento_defensa = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(STAT_MAX)],
        help_text="Training additive for defensa (capped by fuerza/vitalidad).",
    )
    nivel_entrenamiento_equilibrio = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(STAT_MAX)],
        help_text="Training additive for equilibrio (capped by agilidad).",
    )

    # --- 3. Style (PASO 3: catalog FKs are source of truth) ---
    postura_actual = models.ForeignKey(
        "boxers.Postura",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="boxers",
        help_text="Current combat stance (catalog Postura).",
    )
    guardia_actual = models.ForeignKey(
        "boxers.Guardia",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="boxers",
        help_text="Current preferred guard (catalog Guardia).",
    )
    golpes_preferidos = models.ManyToManyField(
        "boxers.Golpe",
        blank=True,
        related_name="boxers_preferidos",
        help_text="Up to 2 preferred punches (enforced in clean / set_golpes_preferidos).",
    )
    habilidades_especiales = models.JSONField(
        default=empty_habilidades_especiales,
        blank=True,
        help_text=(
            "Special skills JSON: {combos, defensas, tecnicas}. "
            "List items are slug strings or {slug, costo_energia?} objects."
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

    def _habilidad_slugs(self, bucket: str) -> list[str]:
        data = self.habilidades_especiales or {}
        return [
            slug
            for slug in (habilidad_entry_slug(e) for e in (data.get(bucket) or []))
            if slug
        ]

    @property
    def tecnicas_aprendidas(self) -> list:
        """Compat shim for training / matches until later steps."""
        return self._habilidad_slugs("tecnicas")

    @tecnicas_aprendidas.setter
    def tecnicas_aprendidas(self, value: list) -> None:
        data = dict(self.habilidades_especiales or empty_habilidades_especiales())
        data["tecnicas"] = [
            seed_habilidad_entry(habilidad_entry_slug(e), kind_bucket="tecnicas")
            for e in (value or [])
        ]
        self.habilidades_especiales = data

    @property
    def combos_aprendidos(self) -> list:
        """Compat shim for training / matches until later steps."""
        return self._habilidad_slugs("combos")

    @combos_aprendidos.setter
    def combos_aprendidos(self, value: list) -> None:
        data = dict(self.habilidades_especiales or empty_habilidades_especiales())
        data["combos"] = [
            seed_habilidad_entry(habilidad_entry_slug(e), kind_bucket="combos")
            for e in (value or [])
        ]
        self.habilidades_especiales = data

    def known_defensas(self) -> list:
        return self._habilidad_slugs("defensas")

    @property
    def postura_combate(self) -> str:
        """Compat slug for API / templates (derived from postura_actual)."""
        if self.postura_actual_id and self.postura_actual:
            return self.postura_actual.nombre.lower()
        return PosturaCombate.ORTODOXA

    @property
    def guardia_preferida(self) -> str:
        """Compat slug for API / CSS (Clásica → ortodoxa)."""
        if not self.guardia_actual_id or not self.guardia_actual:
            return GuardiaPreferida.ORTODOXA
        nombre = self.guardia_actual.nombre
        reverse = {v: k for k, v in GUARDIA_SLUG_TO_NOMBRE.items()}
        return reverse.get(nombre, nombre.lower().replace(" ", "_").replace("-", "_"))

    def get_postura_combate_display(self) -> str:
        if self.postura_actual_id and self.postura_actual:
            return self.postura_actual.nombre
        return PosturaCombate.ORTODOXA.label

    def get_guardia_preferida_display(self) -> str:
        if self.guardia_actual_id and self.guardia_actual:
            return self.guardia_actual.nombre
        return "Clásica"

    def set_golpes_preferidos(self, golpes) -> None:
        """Assign preferred punches (max ``MAX_GOLPES_PREFERIDOS``)."""
        items = list(golpes or [])
        if len(items) > MAX_GOLPES_PREFERIDOS:
            raise ValidationError(
                {
                    "golpes_preferidos": (
                        f"Máximo {MAX_GOLPES_PREFERIDOS} golpes preferidos."
                    )
                }
            )
        if self.pk is None:
            raise ValidationError(
                {"golpes_preferidos": "Guarda el boxer antes de asignar golpes."}
            )
        self.golpes_preferidos.set(items)

    def training_level_cap(self, attr: str) -> int:
        """Primary-dictated cap for ``nivel_entrenamiento_*`` of a trainable derived."""
        return training_level_cap_for(attr, self.fuerza, self.agilidad, self.vitalidad)

    def get_training_level(self, attr: str) -> int:
        field = TRAINING_LEVEL_FIELDS.get(attr)
        if not field:
            return 0
        return int(getattr(self, field) or 0)

    def clamp_training_levels(self) -> dict[str, int]:
        """Shrink training additives that exceed the current primary-based caps."""
        changed: dict[str, int] = {}
        for attr, field in TRAINING_LEVEL_FIELDS.items():
            cap = self.training_level_cap(attr)
            current = int(getattr(self, field) or 0)
            if current > cap:
                setattr(self, field, cap)
                changed[attr] = cap
            elif current < 0:
                setattr(self, field, 0)
                changed[attr] = 0
        return changed

    def raise_training_level(self, attr: str, amount: float | int) -> tuple[int, int]:
        """
        Raise ``nivel_entrenamiento_*`` for a trainable derived attr.

        Cap is dictated by primary attributes via ``training_level_cap``.
        Returns ``(before, after)``. Non-trainable attrs are a no-op ``(0, 0)``.
        """
        field = TRAINING_LEVEL_FIELDS.get(attr)
        if not field:
            return (0, 0)
        before = int(getattr(self, field) or 0)
        try:
            delta = float(amount)
        except (TypeError, ValueError):
            return (before, before)
        if delta == 0:
            return (before, before)
        cap = self.training_level_cap(attr)
        after = max(0, min(cap, int(round(before + delta))))
        setattr(self, field, after)
        return (before, after)

    def calcular_atributos_derivados(self) -> dict[str, int]:
        """
        Recompute derived combat stats from primaries + training levels.

        Daniel’s formulas (clamp 1–100)::

            daño        = fuerza*1.0 + nivel_entrenamiento_daño
            velocidad   = agilidad*1.0 + nivel_entrenamiento_velocidad
            equilibrio  = agilidad*0.5 + nivel_entrenamiento_equilibrio
            resistencia = vitalidad*1.0 + nivel_entrenamiento_resistencia
            defensa     = fuerza*0.5 + vitalidad*0.5 + nivel_entrenamiento_defensa

        Mutates in-memory fields only — never calls ``save`` (avoids recursion
        when invoked from ``Boxer.save``). Returns the new values.
        """
        self.clamp_training_levels()
        values = derive_stats_from_primary(
            self.fuerza,
            self.agilidad,
            self.vitalidad,
            nivel_daño=self.nivel_entrenamiento_daño,
            nivel_velocidad=self.nivel_entrenamiento_velocidad,
            nivel_resistencia=self.nivel_entrenamiento_resistencia,
            nivel_defensa=self.nivel_entrenamiento_defensa,
            nivel_equilibrio=self.nivel_entrenamiento_equilibrio,
        )
        for field, value in values.items():
            setattr(self, field, value)
        return values

    def clean(self) -> None:
        super().clean()
        self.clamp_training_levels()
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
            for item in hab.get(key) or []:
                if isinstance(item, str):
                    continue
                if isinstance(item, dict) and item.get("slug"):
                    continue
                raise ValidationError(
                    {
                        "habilidades_especiales": (
                            f"«{key}» items must be slug strings or "
                            "{slug, costo_energia?} objects."
                        )
                    }
                )
        if self.pk is not None:
            golpe_count = self.golpes_preferidos.count()
            if golpe_count > MAX_GOLPES_PREFERIDOS:
                raise ValidationError(
                    {
                        "golpes_preferidos": (
                            f"Máximo {MAX_GOLPES_PREFERIDOS} golpes preferidos "
                            f"(tiene {golpe_count})."
                        )
                    }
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
        """
        Persist after refreshing derived stats.

        Re-entrancy guard: nested ``save`` (e.g. signals) skips recalc +
        ``full_clean`` and goes straight to ``Model.save``, so recalculation
        inside this method cannot recurse.
        """
        if getattr(self, "_saving_derived", False):
            return super().save(*args, **kwargs)

        self._saving_derived = True
        try:
            self.calcular_atributos_derivados()
            self.full_clean()
            update_fields = kwargs.get("update_fields")
            if update_fields is not None:
                extra = set(DERIVED_FIELDS) | set(TRAINING_LEVEL_FIELDS.values())
                kwargs["update_fields"] = list(set(update_fields) | extra)
            return super().save(*args, **kwargs)
        finally:
            self._saving_derived = False


# PASO 2–3 combat catalog + ConfiguracionCombate.
from .combat_catalog import (  # noqa: E402
    GOLPES_SEED,
    GUARDIAS_SEED,
    POSTURAS_SEED,
    ConfiguracionCombate,
    Golpe,
    Guardia,
    Postura,
    seed_combat_catalog,
)
