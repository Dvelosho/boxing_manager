"""
Step 2 — Daniel’s derived formulas + ``nivel_entrenamiento_equilibrio``.

Formulas (clamp 1–100)::

    daño        = fuerza*1.0 + nivel_entrenamiento_daño
    velocidad   = agilidad*1.0 + nivel_entrenamiento_velocidad
    equilibrio  = agilidad*0.5 + nivel_entrenamiento_equilibrio
    resistencia = vitalidad*1.0 + nivel_entrenamiento_resistencia
    defensa     = fuerza*0.5 + vitalidad*0.5 + nivel_entrenamiento_defensa
"""

import django.core.validators
from django.db import migrations, models

CAP_RATIO = 0.40


def _clamp(value: float, lo: int = 1, hi: int = 100) -> int:
    return max(lo, min(hi, int(round(float(value)))))


def _cap(base: float) -> int:
    return max(0, int(round(base * CAP_RATIO)))


def recompute_derived_with_new_formulas(apps, schema_editor):
    Boxer = apps.get_model("boxers", "Boxer")
    for boxer in Boxer.objects.all().iterator():
        f = int(boxer.fuerza or 1)
        a = int(boxer.agilidad or 1)
        v = int(boxer.vitalidad or 1)

        # Clamp training levels to new primary-weighted caps.
        caps = {
            "nivel_entrenamiento_daño": _cap(f * 1.0),
            "nivel_entrenamiento_defensa": _cap(f * 0.5 + v * 0.5),
            "nivel_entrenamiento_velocidad": _cap(a * 1.0),
            "nivel_entrenamiento_equilibrio": _cap(a * 0.5),
            "nivel_entrenamiento_resistencia": _cap(v * 1.0),
        }
        for field, cap in caps.items():
            current = int(getattr(boxer, field) or 0)
            if current > cap:
                setattr(boxer, field, cap)
            elif current < 0:
                setattr(boxer, field, 0)

        n_daño = int(boxer.nivel_entrenamiento_daño or 0)
        n_def = int(boxer.nivel_entrenamiento_defensa or 0)
        n_vel = int(boxer.nivel_entrenamiento_velocidad or 0)
        n_eq = int(boxer.nivel_entrenamiento_equilibrio or 0)
        n_res = int(boxer.nivel_entrenamiento_resistencia or 0)

        boxer.daño = _clamp(f * 1.0 + n_daño)
        boxer.velocidad = _clamp(a * 1.0 + n_vel)
        boxer.equilibrio = _clamp(a * 0.5 + n_eq)
        boxer.resistencia = _clamp(v * 1.0 + n_res)
        boxer.defensa = _clamp(f * 0.5 + v * 0.5 + n_def)

        boxer.save(
            update_fields=[
                "nivel_entrenamiento_daño",
                "nivel_entrenamiento_defensa",
                "nivel_entrenamiento_velocidad",
                "nivel_entrenamiento_equilibrio",
                "nivel_entrenamiento_resistencia",
                "daño",
                "defensa",
                "velocidad",
                "equilibrio",
                "resistencia",
            ]
        )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("boxers", "0007_guardia_drop_tenacidad_iniciativa"),
    ]

    operations = [
        migrations.AddField(
            model_name="boxer",
            name="nivel_entrenamiento_equilibrio",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for equilibrio (capped by agilidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="nivel_entrenamiento_daño",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for daño (capped by fuerza).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="nivel_entrenamiento_defensa",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for defensa (capped by fuerza/vitalidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="nivel_entrenamiento_resistencia",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for resistencia (capped by vitalidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="nivel_entrenamiento_velocidad",
            field=models.PositiveSmallIntegerField(
                default=0,
                help_text="Training additive for velocidad (capped by agilidad).",
                validators=[
                    django.core.validators.MinValueValidator(0),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.RunPython(recompute_derived_with_new_formulas, noop_reverse),
    ]
