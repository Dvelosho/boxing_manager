"""PASO 2 — Guardia / Postura / Golpe catalog + Daniel seed data."""

import django.core.validators
from django.db import migrations, models


def seed_catalog(apps, schema_editor):
    from boxers.combat_catalog import seed_combat_catalog

    seed_combat_catalog(
        model_guardia=apps.get_model("boxers", "Guardia"),
        model_postura=apps.get_model("boxers", "Postura"),
        model_golpe=apps.get_model("boxers", "Golpe"),
    )


def unseed_catalog(apps, schema_editor):
    Guardia = apps.get_model("boxers", "Guardia")
    Postura = apps.get_model("boxers", "Postura")
    Golpe = apps.get_model("boxers", "Golpe")
    Guardia.objects.all().delete()
    Postura.objects.all().delete()
    Golpe.objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("boxers", "0009_paso1_defensa_vitalidad"),
    ]

    operations = [
        migrations.CreateModel(
            name="Golpe",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("nombre", models.CharField(max_length=80, unique=True)),
                ("descripcion", models.TextField(blank=True)),
                (
                    "costo_energia",
                    models.PositiveSmallIntegerField(
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ]
                    ),
                ),
                (
                    "daño_base",
                    models.PositiveSmallIntegerField(
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ]
                    ),
                ),
                (
                    "velocidad_ejecucion",
                    models.PositiveSmallIntegerField(
                        help_text="Execution speed 1–10 (higher = faster).",
                        validators=[
                            django.core.validators.MinValueValidator(1),
                            django.core.validators.MaxValueValidator(10),
                        ],
                    ),
                ),
                (
                    "probabilidad_acierto",
                    models.FloatField(
                        help_text="Hit chance 0.0–1.0.",
                        validators=[
                            django.core.validators.MinValueValidator(0.0),
                            django.core.validators.MaxValueValidator(1.0),
                        ],
                    ),
                ),
            ],
            options={
                "verbose_name": "golpe",
                "verbose_name_plural": "golpes",
                "ordering": ["nombre"],
            },
        ),
        migrations.CreateModel(
            name="Guardia",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("nombre", models.CharField(max_length=80, unique=True)),
                ("descripcion", models.TextField(blank=True)),
                (
                    "bonificacion_defensa",
                    models.FloatField(
                        default=0.0,
                        help_text="Fractional bonus to defensa (e.g. 0.15 = +15%).",
                    ),
                ),
                (
                    "bonificacion_velocidad",
                    models.FloatField(
                        default=0.0,
                        help_text="Fractional bonus to velocidad.",
                    ),
                ),
                (
                    "bonificacion_daño",
                    models.FloatField(
                        default=0.0,
                        help_text="Fractional bonus to daño.",
                    ),
                ),
                (
                    "penalizacion_defensa",
                    models.FloatField(
                        default=0.0,
                        help_text="Fractional penalty to defensa (stored positive).",
                    ),
                ),
                (
                    "penalizacion_velocidad",
                    models.FloatField(
                        default=0.0,
                        help_text="Fractional penalty to velocidad (stored positive).",
                    ),
                ),
                (
                    "penalizacion_daño",
                    models.FloatField(
                        default=0.0,
                        help_text="Fractional penalty to daño (stored positive).",
                    ),
                ),
                ("descripcion_ventajas", models.TextField(blank=True)),
                ("descripcion_desventajas", models.TextField(blank=True)),
            ],
            options={
                "verbose_name": "guardia",
                "verbose_name_plural": "guardias",
                "ordering": ["nombre"],
            },
        ),
        migrations.CreateModel(
            name="Postura",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("nombre", models.CharField(max_length=80, unique=True)),
                ("descripcion", models.TextField(blank=True)),
                ("bonificacion_daño", models.FloatField(default=0.0)),
                ("bonificacion_velocidad", models.FloatField(default=0.0)),
                ("bonificacion_defensa", models.FloatField(default=0.0)),
                ("penalizacion_daño", models.FloatField(default=0.0)),
                ("penalizacion_velocidad", models.FloatField(default=0.0)),
                ("penalizacion_defensa", models.FloatField(default=0.0)),
                ("descripcion_ventajas", models.TextField(blank=True)),
                ("descripcion_desventajas", models.TextField(blank=True)),
            ],
            options={
                "verbose_name": "postura",
                "verbose_name_plural": "posturas",
                "ordering": ["nombre"],
            },
        ),
        migrations.RunPython(seed_catalog, unseed_catalog),
    ]
