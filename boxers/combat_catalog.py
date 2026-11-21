"""
PASO 2 — combat catalog: Guardia, Postura, Golpe.

Standalone seedable tables. Boxer FKs / ConfiguracionCombate come in PASO 3.
Balance values from Daniel’s PASO 2 plan (do not invent beyond that file).
"""

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Guardia(models.Model):
    """Preferred guard style with % bonuses / penalties on derived combat attrs."""

    nombre = models.CharField(max_length=80, unique=True)
    descripcion = models.TextField(blank=True)
    bonificacion_defensa = models.FloatField(
        default=0.0,
        help_text="Fractional bonus to defensa (e.g. 0.15 = +15%).",
    )
    bonificacion_velocidad = models.FloatField(
        default=0.0,
        help_text="Fractional bonus to velocidad.",
    )
    bonificacion_daño = models.FloatField(
        default=0.0,
        help_text="Fractional bonus to daño.",
    )
    penalizacion_defensa = models.FloatField(
        default=0.0,
        help_text="Fractional penalty to defensa (stored positive).",
    )
    penalizacion_velocidad = models.FloatField(
        default=0.0,
        help_text="Fractional penalty to velocidad (stored positive).",
    )
    penalizacion_daño = models.FloatField(
        default=0.0,
        help_text="Fractional penalty to daño (stored positive).",
    )
    descripcion_ventajas = models.TextField(blank=True)
    descripcion_desventajas = models.TextField(blank=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "guardia"
        verbose_name_plural = "guardias"

    def __str__(self) -> str:
        return self.nombre


class Postura(models.Model):
    """Combat stance with % bonuses / penalties."""

    nombre = models.CharField(max_length=80, unique=True)
    descripcion = models.TextField(blank=True)
    bonificacion_daño = models.FloatField(default=0.0)
    bonificacion_velocidad = models.FloatField(default=0.0)
    bonificacion_defensa = models.FloatField(default=0.0)
    penalizacion_daño = models.FloatField(default=0.0)
    penalizacion_velocidad = models.FloatField(default=0.0)
    penalizacion_defensa = models.FloatField(default=0.0)
    descripcion_ventajas = models.TextField(blank=True)
    descripcion_desventajas = models.TextField(blank=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "postura"
        verbose_name_plural = "posturas"

    def __str__(self) -> str:
        return self.nombre


class Golpe(models.Model):
    """Punch catalog entry used by training / match stubs (PASO 3+ wiring)."""

    nombre = models.CharField(max_length=80, unique=True)
    descripcion = models.TextField(blank=True)
    costo_energia = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    daño_base = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    velocidad_ejecucion = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(10)],
        help_text="Execution speed 1–10 (higher = faster).",
    )
    probabilidad_acierto = models.FloatField(
        validators=[MinValueValidator(0.0), MaxValueValidator(1.0)],
        help_text="Hit chance 0.0–1.0.",
    )

    class Meta:
        ordering = ["nombre"]
        verbose_name = "golpe"
        verbose_name_plural = "golpes"

    def __str__(self) -> str:
        return self.nombre


# ---------------------------------------------------------------------------
# Seed payloads (Daniel’s PASO 2 balance — keep in sync with data migration)
# ---------------------------------------------------------------------------
GUARDIAS_SEED = (
    {
        "nombre": "Clásica",
        "descripcion": "Guardia estándar sin modificadores.",
        "bonificacion_defensa": 0.0,
        "bonificacion_velocidad": 0.0,
        "bonificacion_daño": 0.0,
        "penalizacion_defensa": 0.0,
        "penalizacion_velocidad": 0.0,
        "penalizacion_daño": 0.0,
        "descripcion_ventajas": "Equilibrada; sin bonos ni penalizaciones.",
        "descripcion_desventajas": "No aporta ventajas especiales.",
    },
    {
        "nombre": "Alta",
        "descripcion": "Manos altas protegiendo la cabeza.",
        "bonificacion_defensa": 0.15,
        "bonificacion_velocidad": 0.0,
        "bonificacion_daño": 0.0,
        "penalizacion_defensa": 0.0,
        "penalizacion_velocidad": 0.10,
        "penalizacion_daño": 0.05,
        "descripcion_ventajas": "Protege la cabeza (+15% defensa).",
        "descripcion_desventajas": (
            "Expone el cuerpo; menos movilidad (−10% velocidad, −5% daño)."
        ),
    },
    {
        "nombre": "Philly Shell",
        "descripcion": "Hombro adelantado y contraataque.",
        "bonificacion_defensa": 0.20,
        "bonificacion_velocidad": 0.0,
        "bonificacion_daño": 0.10,
        "penalizacion_defensa": 0.15,
        "penalizacion_velocidad": 0.10,
        "penalizacion_daño": 0.0,
        "descripcion_ventajas": (
            "+20% defensa general y +10% daño al contraataque."
        ),
        "descripcion_desventajas": (
            "Vulnerable al cuerpo (−15% defensa cuerpo, reflejado en "
            "penalizacion_defensa); −10% velocidad como proxy de resistencia/"
            "energía."
        ),
    },
    {
        "nombre": "Peek-a-Boo",
        "descripcion": "Guardia cerrada y agresiva al estilo Peek-a-Boo.",
        "bonificacion_defensa": 0.0,
        "bonificacion_velocidad": 0.15,
        "bonificacion_daño": 0.10,
        "penalizacion_defensa": 0.15,
        "penalizacion_velocidad": 0.10,
        "penalizacion_daño": 0.0,
        "descripcion_ventajas": "+15% velocidad y +10% daño.",
        "descripcion_desventajas": (
            "−15% defensa; −10% resistencia (proxy en penalizacion_velocidad)."
        ),
    },
)

POSTURAS_SEED = (
    {
        "nombre": "Ortodoxa",
        "descripcion": "Postura clásica (zurda atrás).",
        "bonificacion_daño": 0.0,
        "bonificacion_velocidad": 0.0,
        "bonificacion_defensa": 0.0,
        "penalizacion_daño": 0.0,
        "penalizacion_velocidad": 0.0,
        "penalizacion_defensa": 0.0,
        "descripcion_ventajas": "Neutra y versátil.",
        "descripcion_desventajas": "Sin modificadores.",
    },
    {
        "nombre": "Zurda",
        "descripcion": "Southpaw: derecha atrás.",
        "bonificacion_daño": 0.10,
        "bonificacion_velocidad": 0.05,
        "bonificacion_defensa": 0.0,
        "penalizacion_daño": 0.0,
        "penalizacion_velocidad": 0.0,
        "penalizacion_defensa": 0.10,
        "descripcion_ventajas": "+10% daño y +5% velocidad.",
        "descripcion_desventajas": "−10% defensa.",
    },
    {
        "nombre": "Agachada",
        "descripcion": "Centro de gravedad bajo; buenos hooks.",
        "bonificacion_daño": 0.10,
        "bonificacion_velocidad": 0.0,
        "bonificacion_defensa": 0.15,
        "penalizacion_daño": 0.0,
        "penalizacion_velocidad": 0.15,
        "penalizacion_defensa": 0.0,
        "descripcion_ventajas": (
            "+15% defensa y +10% daño (hooks — ver descripción)."
        ),
        "descripcion_desventajas": (
            "−15% velocidad; −10% alcance (sin campo de alcance; solo nota)."
        ),
    },
)

GOLPES_SEED = (
    {
        "nombre": "Jab",
        "descripcion": "Golpe recto rápido de mano delantera.",
        "costo_energia": 5,
        "daño_base": 10,
        "velocidad_ejecucion": 10,
        "probabilidad_acierto": 0.85,
    },
    {
        "nombre": "Cross",
        "descripcion": "Recto potente de mano trasera.",
        "costo_energia": 15,
        "daño_base": 25,
        "velocidad_ejecucion": 7,
        "probabilidad_acierto": 0.75,
    },
    {
        "nombre": "Hook",
        "descripcion": "Gancho lateral.",
        "costo_energia": 20,
        "daño_base": 35,
        "velocidad_ejecucion": 5,
        "probabilidad_acierto": 0.65,
    },
    {
        "nombre": "Uppercut",
        "descripcion": "Ascendente corto.",
        "costo_energia": 25,
        "daño_base": 40,
        "velocidad_ejecucion": 4,
        "probabilidad_acierto": 0.55,
    },
    {
        "nombre": "Body Shot",
        "descripcion": "Golpe al cuerpo.",
        "costo_energia": 15,
        "daño_base": 20,
        "velocidad_ejecucion": 6,
        "probabilidad_acierto": 0.70,
    },
    {
        "nombre": "Overhand",
        "descripcion": "Sobremano amplio y potente.",
        "costo_energia": 30,
        "daño_base": 45,
        "velocidad_ejecucion": 3,
        "probabilidad_acierto": 0.50,
    },
)


def seed_combat_catalog(*, model_guardia=None, model_postura=None, model_golpe=None):
    """
    Upsert seed rows by ``nombre``.

    Accepts optional historical models (migrations) or defaults to live models.
    """
    GuardiaModel = model_guardia or Guardia
    PosturaModel = model_postura or Postura
    GolpeModel = model_golpe or Golpe

    for row in GUARDIAS_SEED:
        defaults = {k: v for k, v in row.items() if k != "nombre"}
        GuardiaModel.objects.update_or_create(nombre=row["nombre"], defaults=defaults)
    for row in POSTURAS_SEED:
        defaults = {k: v for k, v in row.items() if k != "nombre"}
        PosturaModel.objects.update_or_create(nombre=row["nombre"], defaults=defaults)
    for row in GOLPES_SEED:
        defaults = {k: v for k, v in row.items() if k != "nombre"}
        GolpeModel.objects.update_or_create(nombre=row["nombre"], defaults=defaults)


class ConfiguracionCombate(models.Model):
    """
    Pre-fight style picks for one boxer in one match (PASO 3).

    Consumed by match simulation (PASO 4) for style mods and preferred punches.
    """

    boxeador = models.ForeignKey(
        "boxers.Boxer",
        on_delete=models.CASCADE,
        related_name="configuraciones_combate",
    )
    combate = models.ForeignKey(
        "matches.Match",
        on_delete=models.CASCADE,
        related_name="configuraciones",
    )
    guardia_elegida = models.ForeignKey(
        Guardia,
        on_delete=models.PROTECT,
        related_name="configuraciones",
    )
    postura_elegida = models.ForeignKey(
        Postura,
        on_delete=models.PROTECT,
        related_name="configuraciones",
    )
    golpe_1 = models.ForeignKey(
        Golpe,
        on_delete=models.PROTECT,
        related_name="configuraciones_como_golpe_1",
        null=True,
        blank=True,
    )
    golpe_2 = models.ForeignKey(
        Golpe,
        on_delete=models.PROTECT,
        related_name="configuraciones_como_golpe_2",
        null=True,
        blank=True,
    )
    fecha_configuracion = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-fecha_configuracion"]
        verbose_name = "configuración de combate"
        verbose_name_plural = "configuraciones de combate"
        constraints = [
            models.UniqueConstraint(
                fields=["boxeador", "combate"],
                name="uniq_configuracion_boxeador_combate",
            )
        ]

    def __str__(self) -> str:
        return f"Config {self.boxeador_id} @ match {self.combate_id}"

    def clean(self) -> None:
        from django.core.exceptions import ValidationError

        super().clean()
        if (
            self.golpe_1_id
            and self.golpe_2_id
            and self.golpe_1_id == self.golpe_2_id
        ):
            raise ValidationError(
                {"golpe_2": "golpe_1 y golpe_2 deben ser distintos."}
            )

    def save(self, *args, **kwargs):
        """PASO 6 — configs are immutable after the first Confirm."""
        from django.core.exceptions import ValidationError

        if self.pk and type(self).objects.filter(pk=self.pk).exists():
            raise ValidationError(
                "La configuración de combate no se puede modificar."
            )
        super().save(*args, **kwargs)
