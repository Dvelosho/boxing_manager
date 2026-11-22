"""Boxer creation helpers — primary-stat pool + derived seeding."""

from __future__ import annotations

import random
from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction

from gyms.models import Gym

from .models import (
    COMBO_CATALOG,
    CREATION_PRIMARY_BASE,
    CREATION_PRIMARY_POOL,
    CREATION_SKILL_BASE,
    CREATION_SKILL_POOL,
    GUARDIA_SLUG_TO_NOMBRE,
    PHYSICAL_ATTR_RANGES,
    POSTURA_SLUG_TO_NOMBRE,
    PRIMARY_FIELDS,
    TECHNIQUE_CATALOG,
    WEIGHT_CATEGORY_PHYSIQUE,
    ActivityState,
    Boxer,
    Guardia,
    GuardiaPreferida,
    Postura,
    PosturaCombate,
    WeightCategory,
    derive_stats_from_primary,
    empty_habilidades_especiales,
    seed_habilidad_entry,
)


def _rand_int(lo: int, hi: int) -> int:
    return random.randint(lo, hi)


def randomize_physique(categoria_peso: str) -> dict[str, Any]:
    """Pick age / weight / height / reach for a category (primaries set by pool)."""
    try:
        category = WeightCategory(categoria_peso)
    except ValueError as exc:
        raise ValidationError({"categoria_peso": "Categoría de peso no válida."}) from exc

    age_range, peso_range, estatura_range, alcance_range = WEIGHT_CATEGORY_PHYSIQUE[
        category
    ]
    return {
        "edad": _rand_int(*age_range),
        "peso": Decimal(_rand_int(*peso_range)),
        "estatura": _rand_int(*estatura_range),
        "alcance": _rand_int(*alcance_range),
    }


def validate_skill_allocation(bonuses: dict[str, int]) -> dict[str, int]:
    """
    Ensure creation bonuses cover every primary and spend exactly the pool.

    ``bonuses`` maps primary name → extra points above CREATION_PRIMARY_BASE.
    Accepts legacy skill keys and folds them into primaries when present.
    """
    bonuses = _normalize_creation_bonuses(bonuses)
    cleaned: dict[str, int] = {}
    errors: dict[str, str] = {}
    total = 0
    for field in PRIMARY_FIELDS:
        raw = bonuses.get(field, 0)
        try:
            value = int(raw)
        except (TypeError, ValueError):
            errors[field] = "Debe ser un número entero."
            continue
        if value < 0:
            errors[field] = "No puede ser negativo."
            continue
        final = CREATION_PRIMARY_BASE + value
        if final > 100:
            errors[field] = (
                f"El atributo no puede superar 100 (base {CREATION_PRIMARY_BASE})."
            )
            continue
        cleaned[field] = value
        total += value

    if errors:
        raise ValidationError(errors)
    if total != CREATION_PRIMARY_POOL:
        raise ValidationError(
            {
                "__all__": (
                    f"Debes repartir exactamente {CREATION_PRIMARY_POOL} puntos "
                    f"(repartidos: {total})."
                )
            }
        )
    return cleaned


def _normalize_creation_bonuses(bonuses: dict[str, int] | None) -> dict[str, int]:
    """Map legacy jab/cross/… bonuses into primary-stat bonuses when needed."""
    raw = dict(bonuses or {})
    if any(k in raw for k in PRIMARY_FIELDS):
        return {f: int(raw.get(f, 0) or 0) for f in PRIMARY_FIELDS}

    # Legacy six-skill pool → fold into three primaries (keeps older tests working).
    legacy = ("jab", "cross", "hook", "uppercut", "defensa", "movimiento")
    if any(k in raw for k in legacy):
        jab = int(raw.get("jab", 0) or 0)
        cross = int(raw.get("cross", 0) or 0)
        hook = int(raw.get("hook", 0) or 0)
        uppercut = int(raw.get("uppercut", 0) or 0)
        defensa = int(raw.get("defensa", 0) or 0)
        movimiento = int(raw.get("movimiento", 0) or 0)
        fuerza = jab + cross + hook + uppercut
        agilidad = movimiento + (hook // 2)
        vitalidad = defensa + (uppercut // 2)
        # Scale to exact CREATION_PRIMARY_POOL while preserving relative weights.
        total = fuerza + agilidad + vitalidad
        if total <= 0:
            return {f: CREATION_PRIMARY_POOL // len(PRIMARY_FIELDS) for f in PRIMARY_FIELDS}
        scaled = {
            "fuerza": round(fuerza * CREATION_PRIMARY_POOL / total),
            "agilidad": round(agilidad * CREATION_PRIMARY_POOL / total),
            "vitalidad": round(vitalidad * CREATION_PRIMARY_POOL / total),
        }
        drift = CREATION_PRIMARY_POOL - sum(scaled.values())
        scaled["fuerza"] += drift
        return scaled

    return {f: 0 for f in PRIMARY_FIELDS}


def starter_habilidades(
    primaries: dict[str, int],
) -> dict[str, list]:
    """
    Seed combos / defensas / tecnicas from invested primaries.

    Punch / combo / defense entries are objects with ``slug`` + ``costo_energia``.
    """
    hab = empty_habilidades_especiales()
    # Basic punches unlocked for every starter.
    hab["tecnicas"] = [
        seed_habilidad_entry(entry["slug"], kind_bucket="tecnicas")
        for entry in TECHNIQUE_CATALOG
        if entry["kind"] == "punch"
    ]
    # Basic evasions / blocks.
    hab["defensas"] = [
        seed_habilidad_entry(slug, kind_bucket="defensas")
        for slug in ("slip", "step_back", "block")
    ]
    # Unlock a starter combo when fuerza+agilidad were invested.
    fuerza = primaries.get("fuerza", CREATION_PRIMARY_BASE)
    agilidad = primaries.get("agilidad", CREATION_PRIMARY_BASE)
    if (
        fuerza >= CREATION_PRIMARY_BASE + 5
        and agilidad >= CREATION_PRIMARY_BASE + 5
    ):
        hab["combos"] = [
            seed_habilidad_entry(COMBO_CATALOG[0]["slug"], kind_bucket="combos")
        ]
    return hab


# Kept for imports that still call the old name.
def starter_techniques_for_skills(skills: dict[str, int]) -> tuple[list[str], list[str]]:
    hab = starter_habilidades(skills)
    from .models import habilidad_entry_slug

    tecnicas = [habilidad_entry_slug(e) for e in hab["tecnicas"] + hab["defensas"]]
    combos = [habilidad_entry_slug(e) for e in hab["combos"]]
    return tecnicas, combos


def resolve_postura(postura: Postura | str | None = None) -> Postura:
    """Resolve a Postura instance from catalog nombre or legacy slug."""
    if isinstance(postura, Postura):
        return postura
    raw = str(postura or PosturaCombate.ORTODOXA).strip()
    slug = raw.lower()
    nombre = POSTURA_SLUG_TO_NOMBRE.get(slug)
    try:
        if nombre:
            return Postura.objects.get(nombre=nombre)
        return Postura.objects.get(nombre__iexact=raw)
    except Postura.DoesNotExist as exc:
        raise ValidationError({"postura_actual": "Postura no válida."}) from exc


def resolve_guardia(guardia: Guardia | str | None = None) -> Guardia:
    """Resolve a Guardia instance from catalog nombre or legacy slug."""
    if isinstance(guardia, Guardia):
        return guardia
    raw = str(guardia or GuardiaPreferida.ORTODOXA).strip()
    slug = raw.lower().replace(" ", "_").replace("-", "_")
    nombre = GUARDIA_SLUG_TO_NOMBRE.get(slug)
    try:
        if nombre:
            return Guardia.objects.get(nombre=nombre)
        return Guardia.objects.get(nombre__iexact=raw)
    except Guardia.DoesNotExist as exc:
        raise ValidationError({"guardia_actual": "Guardia no válida."}) from exc


@transaction.atomic
def create_boxer(
    *,
    gym: Gym,
    nombre: str,
    apodo: str = "",
    categoria_peso: str = WeightCategory.LIGERO,
    skill_bonuses: dict[str, int] | None = None,
    postura_combate: str | Postura | None = None,
    guardia_preferida: str | Guardia | None = None,
    postura_actual: Postura | str | None = None,
    guardia_actual: Guardia | str | None = None,
    golpes_preferidos=None,
    foto=None,
) -> Boxer:
    """
    Create a roster boxer: spend the primary pool, seed derived stats, enforce capacity.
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

    bonuses = validate_skill_allocation(skill_bonuses)
    primaries = {
        field: CREATION_PRIMARY_BASE + bonuses[field] for field in PRIMARY_FIELDS
    }
    physique = randomize_physique(categoria_peso)
    derived = derive_stats_from_primary(
        primaries["fuerza"], primaries["agilidad"], primaries["vitalidad"]
    )
    habilidades = starter_habilidades(primaries)

    postura = resolve_postura(postura_actual or postura_combate)
    guardia = resolve_guardia(guardia_actual or guardia_preferida)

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
        postura_actual=postura,
        guardia_actual=guardia,
        habilidades_especiales=habilidades,
        foto=foto,
        **physique,
        **primaries,
        **derived,
    )
    boxer.save()
    if golpes_preferidos is not None:
        boxer.set_golpes_preferidos(golpes_preferidos)
    return boxer


@transaction.atomic
def deactivate_boxer(boxer: Boxer) -> Boxer:
    """
    Soft-delete a roster boxer (``activo=False``).

    Frees a gym capacity slot. Blocks if the boxer has pending matches.
    """
    from django.db.models import Q

    from matches.models import Match, MatchStatus

    if not boxer.activo:
        return boxer

    pending = Match.objects.filter(
        Q(boxer_a=boxer) | Q(boxer_b=boxer),
        status=MatchStatus.PENDING,
    ).exists()
    if pending:
        raise ValidationError(
            "No puedes eliminar un boxer con combates pendientes. "
            "Cancela o simula esos combates primero."
        )

    boxer.activo = False
    boxer.save(update_fields=["activo"])
    return boxer


# Silence unused-import lint for aliases re-exported to older callers.
_ = (CREATION_SKILL_BASE, CREATION_SKILL_POOL, PHYSICAL_ATTR_RANGES)
