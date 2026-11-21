# Hierarchical Boxer stats: primary → derived → style.
# Clean cut from jab/cross/… with a data migration that maps legacy columns.

import django.core.validators
from django.db import migrations, models

import boxers.models


def _clamp(value, default=50):
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        n = default
    return max(1, min(100, n))


def forwards_map_legacy_stats(apps, schema_editor):
    Boxer = apps.get_model("boxers", "Boxer")
    evasion_or_defense = {"slip", "roll", "step_back", "block", "parry", "clinch"}
    punches = {"jab", "cross", "hook", "uppercut"}

    for boxer in Boxer.objects.all().iterator():
        fuerza = _clamp(getattr(boxer, "fuerza", 50), 50)
        agilidad = _clamp(getattr(boxer, "agilidad", 50), 50)
        vitalidad = _clamp(getattr(boxer, "vitalidad", 50), 50)
        velocidad = _clamp(getattr(boxer, "velocidad", 50), 50)
        defensa_old = _clamp(getattr(boxer, "defensa", 50), 50)
        jab = _clamp(getattr(boxer, "jab", 20), 20)
        cross = _clamp(getattr(boxer, "cross", 20), 20)
        hook = _clamp(getattr(boxer, "hook", 20), 20)
        uppercut = _clamp(getattr(boxer, "uppercut", 20), 20)
        movimiento = _clamp(getattr(boxer, "movimiento", 20), 20)

        daño = _clamp((jab + cross + hook + uppercut) / 4)
        # Prefer stored defensa; blend with primary-derived estimate if very low.
        defensa = _clamp(0.7 * defensa_old + 0.3 * (0.45 * agilidad + 0.35 * vitalidad + 0.20 * fuerza))
        resistencia = _clamp(0.80 * vitalidad + 0.20 * fuerza)
        tenacidad = _clamp(0.70 * vitalidad + 0.30 * fuerza)
        equilibrio = _clamp(0.5 * agilidad + 0.5 * movimiento)
        iniciativa = _clamp(0.5 * velocidad + 0.5 * movimiento)

        tecnicas = list(getattr(boxer, "tecnicas_aprendidas", None) or [])
        combos = list(getattr(boxer, "combos_aprendidos", None) or [])
        if not isinstance(tecnicas, list):
            tecnicas = []
        if not isinstance(combos, list):
            combos = []

        defensas = [s for s in tecnicas if s in evasion_or_defense]
        punch_techs = [s for s in tecnicas if s in punches or s not in evasion_or_defense]
        # Keep non-defense leftovers as tecnicas; ensure punch basics if empty.
        if not punch_techs:
            punch_techs = ["jab", "cross", "hook", "uppercut"]
        if not defensas:
            defensas = ["slip", "step_back"]

        boxer.fuerza = fuerza
        boxer.agilidad = agilidad
        boxer.vitalidad = vitalidad
        boxer.daño = daño
        boxer.defensa = defensa
        boxer.resistencia = resistencia
        boxer.velocidad = velocidad
        boxer.tenacidad = tenacidad
        boxer.equilibrio = equilibrio
        boxer.iniciativa = iniciativa
        boxer.postura_combate = "ortodoxa"
        boxer.habilidades_especiales = {
            "combos": combos,
            "defensas": defensas,
            "tecnicas": punch_techs,
        }
        boxer.save(
            update_fields=[
                "fuerza",
                "agilidad",
                "vitalidad",
                "daño",
                "defensa",
                "resistencia",
                "velocidad",
                "tenacidad",
                "equilibrio",
                "iniciativa",
                "postura_combate",
                "habilidades_especiales",
            ]
        )


def noop_reverse(apps, schema_editor):
    # Legacy columns are dropped; reverse is a no-op beyond schema reverse.
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("boxers", "0004_match_sim_fight_record"),
    ]

    operations = [
        # 1) Add new columns (legacy still present for the data copy).
        migrations.AddField(
            model_name="boxer",
            name="daño",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: damage output (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="equilibrio",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: balance and recovery after hits (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="habilidades_especiales",
            field=models.JSONField(
                blank=True,
                default=boxers.models.empty_habilidades_especiales,
                help_text=(
                    "Special skills JSON: {combos: [...], defensas: [...], tecnicas: [...]}."
                ),
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="iniciativa",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: first-move / ring control (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="postura_combate",
            field=models.CharField(
                choices=[
                    ("ortodoxa", "Ortodoxa"),
                    ("zurda", "Zurda"),
                    ("agachada", "Agachada (Peek-a-boo)"),
                ],
                default="ortodoxa",
                help_text="Combat stance: Ortodoxa, Zurda, or Agachada (Peek-a-boo).",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="resistencia",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: stamina over rounds (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="tenacidad",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: chin / willpower (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        # 2) Copy legacy jab/cross/… into the new hierarchy.
        migrations.RunPython(forwards_map_legacy_stats, noop_reverse),
        # 3) Drop legacy skill / JSON columns.
        migrations.RemoveField(model_name="boxer", name="combos_aprendidos"),
        migrations.RemoveField(model_name="boxer", name="cross"),
        migrations.RemoveField(model_name="boxer", name="hook"),
        migrations.RemoveField(model_name="boxer", name="jab"),
        migrations.RemoveField(model_name="boxer", name="movimiento"),
        migrations.RemoveField(model_name="boxer", name="tecnicas_aprendidas"),
        migrations.RemoveField(model_name="boxer", name="uppercut"),
        # 4) Tighten validators / help text on kept columns.
        migrations.AlterField(
            model_name="boxer",
            name="agilidad",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Primary: footwork and reflexes (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="defensa",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: defensive skill (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="fuerza",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Primary: raw power (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="velocidad",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Derived: hand/foot speed (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="vitalidad",
            field=models.PositiveSmallIntegerField(
                default=35,
                help_text="Primary: durability / recovery base (1–100).",
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(100),
                ],
            ),
        ),
    ]
