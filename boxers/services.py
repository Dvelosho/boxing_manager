"""Boxer creation helpers — skill pool + randomized physique."""

from __future__ import annotations

import random
from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction

from gyms.models import Gym

from .models import (
    COMBO_CATALOG,
    CORE_SKILL_FIELDS,
    CREATION_SKILL_BASE,
    CREATION_SKILL_POOL,
    PHYSICAL_ATTR_RANGES,
    TECHNIQUE_CATALOG,
    WEIGHT_CATEGORY_PHYSIQUE,
    ActivityState,
    Boxer,
    WeightCategory,
)


def _rand_int(lo: int, hi: int) -> int:
    return random.randint(lo, hi)


def randomize_physique(categoria_peso: str) -> dict[str, Any]:
    """Pick age / weight / height / reach / physical attrs for a category."""
    try:
        category = WeightCategory(categoria_peso)
    except ValueError as exc:
        raise ValidationError({"categoria_peso": "Categoría de peso no válida."}) from exc

    age_range, peso_range, estatura_range, alcance_range = WEIGHT_CATEGORY_PHYSIQUE[
        category
    ]
    physique = {
        "edad": _rand_int(*age_range),
        "peso": Decimal(_rand_int(*peso_range)),
        "estatura": _rand_int(*estatura_range),
        "alcance": _rand_int(*alcance_range),
    }
    for field, (lo, hi) in PHYSICAL_ATTR_RANGES.items():
        physique[field] = _rand_int(lo, hi)
    return physique


def validate_skill_allocation(bonuses: dict[str, int]) -> dict[str, int]:
    """
    Ensure creation bonuses cover every core skill and spend exactly the pool.

    ``bonuses`` maps skill name → extra points above CREATION_SKILL_BASE.
    """
    cleaned: dict[str, int] = {}
    errors: dict[str, str] = {}
    total = 0
    for field in CORE_SKILL_FIELDS:
        raw = bonuses.get(field, 0)
        try:
            value = int(raw)
        except (TypeError, ValueError):
            errors[field] = "Debe ser un número entero."
            continue
        if value < 0:
            errors[field] = "No puede ser negativo."
            continue
        final = CREATION_SKILL_BASE + value
        if final > 100:
            errors[field] = f"El skill no puede superar 100 (base {CREATION_SKILL_BASE})."
            continue
        cleaned[field] = value
        total += value

    if errors:
        raise ValidationError(errors)
    if total != CREATION_SKILL_POOL:
        raise ValidationError(
            {
                "__all__": (
                    f"Debes repartir exactamente {CREATION_SKILL_POOL} puntos "
                    f"(repartidos: {total})."
                )
            }
        )
    return cleaned


def starter_techniques_for_skills(skills: dict[str, int]) -> tuple[list[str], list[str]]:
    """
    Seed a lean set of known techniques from allocated skills.

    Later rounds can expand these lists / swap to Technique & Combo models.
    """
    techniques: list[str] = []
    for entry in TECHNIQUE_CATALOG:
        slug = entry["slug"]
        if slug in skills and skills[slug] >= CREATION_SKILL_BASE:
            techniques.append(slug)
    # Always know basic evasions at a low level once created.
    for slug in ("slip", "step_back"):
        if slug not in techniques:
            techniques.append(slug)

    combos: list[str] = []
    # Unlock the simplest combo if jab + hook were invested in.
    jab = skills.get("jab", CREATION_SKILL_BASE)
    hook = skills.get("hook", CREATION_SKILL_BASE)
    if jab >= CREATION_SKILL_BASE + 5 and hook >= CREATION_SKILL_BASE + 5:
        combos.append(COMBO_CATALOG[0]["slug"])
    return techniques, combos


@transaction.atomic
def create_boxer(
    *,
    gym: Gym,
    nombre: str,
    apodo: str = "",
    categoria_peso: str = WeightCategory.LIGERO,
    skill_bonuses: dict[str, int] | None = None,
    foto=None,
) -> Boxer:
    """
    Create a roster boxer: spend the skill pool, randomize physique, enforce capacity.
    """
    if not gym.can_add_boxer():
        raise ValidationError(
            {
                "gym": (
                    f"El gimnasio «{gym.nombre}» está al máximo "
                    f"({gym.capacidad_maxima} boxers)."
                )
            }
        )

    bonuses = validate_skill_allocation(skill_bonuses or {f: 0 for f in CORE_SKILL_FIELDS})
    # Default equal-ish spend if caller passed empty zeros incorrectly is already
    # rejected by validate; callers must supply a full pool spend.
    skills = {field: CREATION_SKILL_BASE + bonuses[field] for field in CORE_SKILL_FIELDS}
    physique = randomize_physique(categoria_peso)
    tecnicas, combos = starter_techniques_for_skills(skills)

    boxer = Boxer(
        gym=gym,
        nombre=nombre.strip(),
        apodo=(apodo or "").strip(),
        categoria_peso=categoria_peso,
        estado=ActivityState.RESTING,
        energia=100,
        moral=100,
        salud=100,
        entrenamiento_sesiones=0,
        entrenamiento_progreso=0,
        tecnicas_aprendidas=tecnicas,
        combos_aprendidos=combos,
        foto=foto,
        **physique,
        **skills,
    )
    boxer.save()
    return boxer
