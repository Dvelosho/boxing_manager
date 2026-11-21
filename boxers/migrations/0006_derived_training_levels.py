# Training-level additives + recompute derived with Daniel’s formulas.

import django.core.validators
from django.db import migrations, models


def _clamp(value, default=50):
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        n = default
    return max(1, min(100, n))


def forwards_recompute_derived(apps, schema_editor):
    """Apply Daniel’s formulas (training levels start at 0)."""
    Boxer = apps.get_model("boxers", "Boxer")
    for boxer in Boxer.objects.all().iterator():
        f = _clamp(boxer.fuerza)
        a = _clamp(boxer.agilidad)
        v = _clamp(boxer.vitalidad)
        daño = _clamp(f * 0.7 + a * 0.3)
        velocidad = _clamp(a * 0.8 + v * 0.2)
        resistencia = _clamp(v * 0.8 + f * 0.2)
        defensa = _clamp(a * 0.5 + v * 0.5)
        equilibrio = _clamp(a * 0.6 + f * 0.4)
        tenacidad = _clamp(v * 0.7 + f * 0.3)
        iniciativa = _clamp(a * 0.7 + velocidad * 0.3)
        boxer.daño = daño
        boxer.velocidad = velocidad
        boxer.resistencia = resistencia
        boxer.defensa = defensa
        boxer.equilibrio = equilibrio
        boxer.tenacidad = tenacidad
        boxer.iniciativa = iniciativa
        boxer.save(
            update_fields=[
                "daño",
                "velocidad",
                "resistencia",
                "defensa",
                "equilibrio",
                "tenacidad",
                "iniciativa",
            ]
        )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("boxers", "0005_hierarchical_stats"),
    ]

    operations = [
        migrations.AddField(
            model_name="boxer",
            name="nivel_entrenamiento_daño",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for daño (capped by fuerza/agilidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="nivel_entrenamiento_defensa",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for defensa (capped by agilidad/vitalidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="nivel_entrenamiento_resistencia",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for resistencia (capped by vitalidad/fuerza).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="nivel_entrenamiento_velocidad",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for velocidad (capped by agilidad/vitalidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.RunPython(forwards_recompute_derived, noop_reverse),
    ]
