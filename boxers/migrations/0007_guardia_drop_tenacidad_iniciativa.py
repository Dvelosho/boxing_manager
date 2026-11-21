"""
Step 1 — guardias + secondary trim:

- Drop derived ``tenacidad`` / ``iniciativa`` (and any leftover values)
- Add ``guardia_preferida`` (ortodoxa / alta / philly_shell / peek_a_boo)
- Normalize ``habilidades_especiales`` list items to
  ``{slug, costo_energia}`` using catalog defaults
"""

import boxers.models
from django.db import migrations, models


# Snapshot of catalog costs at migration time (stable if catalogs later change).
_COST_BY_SLUG = {
    "jab": 2,
    "cross": 3,
    "hook": 4,
    "uppercut": 5,
    "slip": 3,
    "roll": 4,
    "step_back": 2,
    "block": 2,
    "parry": 3,
    "clinch": 4,
    "double_jab_hook": 8,
    "jab_cross_evasion_hook": 12,
    "double_jab_evasion_hook": 11,
}


def _entry_slug(entry) -> str:
    if isinstance(entry, dict):
        return str(entry.get("slug") or "")
    return str(entry or "")


def _normalize_list(raw_list, *, default_cost: int = 0) -> list:
    out = []
    seen = set()
    for entry in raw_list or []:
        slug = _entry_slug(entry)
        if not slug or slug in seen:
            continue
        seen.add(slug)
        if isinstance(entry, dict) and entry.get("costo_energia") is not None:
            try:
                cost = int(entry["costo_energia"])
            except (TypeError, ValueError):
                cost = _COST_BY_SLUG.get(slug, default_cost)
        else:
            cost = _COST_BY_SLUG.get(slug, default_cost)
        out.append({"slug": slug, "costo_energia": cost})
    return out


def seed_habilidades_costo_energia(apps, schema_editor):
    Boxer = apps.get_model("boxers", "Boxer")
    for boxer in Boxer.objects.all().iterator():
        hab = boxer.habilidades_especiales
        if not isinstance(hab, dict):
            hab = {"combos": [], "defensas": [], "tecnicas": []}
        new_hab = {
            "combos": _normalize_list(hab.get("combos")),
            "defensas": _normalize_list(hab.get("defensas")),
            "tecnicas": _normalize_list(hab.get("tecnicas")),
        }
        if new_hab != hab:
            boxer.habilidades_especiales = new_hab
            boxer.save(update_fields=["habilidades_especiales"])


def noop_reverse(apps, schema_editor):
    # Dropping object form back to bare slugs is lossy for overrides; leave as-is.
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("boxers", "0006_derived_training_levels"),
    ]

    operations = [
        migrations.AddField(
            model_name="boxer",
            name="guardia_preferida",
            field=models.CharField(
                choices=[
                    ("ortodoxa", "Ortodoxa"),
                    ("alta", "Alta"),
                    ("philly_shell", "Philly Shell"),
                    ("peek_a_boo", "Peek-a-Boo"),
                ],
                default="ortodoxa",
                help_text=(
                    "Preferred guard: Ortodoxa, Alta, Philly Shell, or Peek-a-Boo."
                ),
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="habilidades_especiales",
            field=models.JSONField(
                blank=True,
                default=boxers.models.empty_habilidades_especiales,
                help_text=(
                    "Special skills JSON: {combos, defensas, tecnicas}. "
                    "List items are slug strings or {slug, costo_energia?} objects."
                ),
            ),
        ),
        migrations.AlterField(
            model_name="boxer",
            name="postura_combate",
            field=models.CharField(
                choices=[
                    ("ortodoxa", "Ortodoxa"),
                    ("zurda", "Zurda"),
                    ("agachada", "Agachada"),
                ],
                default="ortodoxa",
                help_text="Combat stance: Ortodoxa, Zurda, or Agachada.",
                max_length=20,
            ),
        ),
        migrations.RunPython(seed_habilidades_costo_energia, noop_reverse),
        migrations.RemoveField(
            model_name="boxer",
            name="iniciativa",
        ),
        migrations.RemoveField(
            model_name="boxer",
            name="tenacidad",
        ),
    ]
