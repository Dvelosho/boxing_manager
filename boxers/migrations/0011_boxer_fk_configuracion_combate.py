"""
PASO 3 — Boxer catalog FKs + ConfiguracionCombate.

Maps legacy CharFields ``postura_combate`` / ``guardia_preferida`` onto
catalog Postura / Guardia, then drops the CharFields.
"""

import django.db.models.deletion
from django.db import migrations, models

POSTURA_SLUG_TO_NOMBRE = {
    "ortodoxa": "Ortodoxa",
    "zurda": "Zurda",
    "agachada": "Agachada",
}
GUARDIA_SLUG_TO_NOMBRE = {
    "ortodoxa": "Clásica",
    "alta": "Alta",
    "philly_shell": "Philly Shell",
    "peek_a_boo": "Peek-a-Boo",
}


def map_charfields_to_fks(apps, schema_editor):
    Boxer = apps.get_model("boxers", "Boxer")
    Postura = apps.get_model("boxers", "Postura")
    Guardia = apps.get_model("boxers", "Guardia")

    postura_by_nombre = {p.nombre: p for p in Postura.objects.all()}
    guardia_by_nombre = {g.nombre: g for g in Guardia.objects.all()}
    default_postura = postura_by_nombre.get("Ortodoxa")
    default_guardia = guardia_by_nombre.get("Clásica")

    for boxer in Boxer.objects.all().iterator():
        postura_slug = (getattr(boxer, "postura_combate", None) or "ortodoxa").lower()
        guardia_slug = (getattr(boxer, "guardia_preferida", None) or "ortodoxa").lower()
        postura = postura_by_nombre.get(
            POSTURA_SLUG_TO_NOMBRE.get(postura_slug, "Ortodoxa"),
            default_postura,
        )
        guardia = guardia_by_nombre.get(
            GUARDIA_SLUG_TO_NOMBRE.get(guardia_slug, "Clásica"),
            default_guardia,
        )
        boxer.postura_actual = postura
        boxer.guardia_actual = guardia
        boxer.save(update_fields=["postura_actual", "guardia_actual"])


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("boxers", "0010_guardia_postura_golpe"),
        ("matches", "0001_match_sim_fight_record"),
    ]

    operations = [
        migrations.AddField(
            model_name="boxer",
            name="guardia_actual",
            field=models.ForeignKey(
                blank=True,
                help_text="Current preferred guard (catalog Guardia).",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="boxers",
                to="boxers.guardia",
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="postura_actual",
            field=models.ForeignKey(
                blank=True,
                help_text="Current combat stance (catalog Postura).",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="boxers",
                to="boxers.postura",
            ),
        ),
        migrations.AddField(
            model_name="boxer",
            name="golpes_preferidos",
            field=models.ManyToManyField(
                blank=True,
                help_text=(
                    "Up to 2 preferred punches (enforced in clean / "
                    "set_golpes_preferidos)."
                ),
                related_name="boxers_preferidos",
                to="boxers.golpe",
            ),
        ),
        migrations.RunPython(map_charfields_to_fks, noop_reverse),
        migrations.RemoveField(
            model_name="boxer",
            name="guardia_preferida",
        ),
        migrations.RemoveField(
            model_name="boxer",
            name="postura_combate",
        ),
        migrations.CreateModel(
            name="ConfiguracionCombate",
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
                ("fecha_configuracion", models.DateTimeField(auto_now_add=True)),
                (
                    "boxeador",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="configuraciones_combate",
                        to="boxers.boxer",
                    ),
                ),
                (
                    "combate",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="configuraciones",
                        to="matches.match",
                    ),
                ),
                (
                    "golpe_1",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="configuraciones_como_golpe_1",
                        to="boxers.golpe",
                    ),
                ),
                (
                    "golpe_2",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="configuraciones_como_golpe_2",
                        to="boxers.golpe",
                    ),
                ),
                (
                    "guardia_elegida",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="configuraciones",
                        to="boxers.guardia",
                    ),
                ),
                (
                    "postura_elegida",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="configuraciones",
                        to="boxers.postura",
                    ),
                ),
            ],
            options={
                "verbose_name": "configuración de combate",
                "verbose_name_plural": "configuraciones de combate",
                "ordering": ["-fecha_configuracion"],
                "constraints": [
                    models.UniqueConstraint(
                        fields=("boxeador", "combate"),
                        name="uniq_configuracion_boxeador_combate",
                    )
                ],
            },
        ),
    ]
