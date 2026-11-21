"""JSON API for the React BoxerProfile island."""

from __future__ import annotations

from functools import wraps

from django.http import HttpRequest, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_GET

from .models import (
    COMBO_CATALOG,
    DERIVED_FIELDS,
    PRIMARY_FIELDS,
    TECHNIQUE_CATALOG,
    Boxer,
    normalize_habilidad_entry,
)

_COMBO_BY_SLUG = {c["slug"]: c for c in COMBO_CATALOG}
_TECH_BY_SLUG = {t["slug"]: t for t in TECHNIQUE_CATALOG}


def api_login_required(view):
    @wraps(view)
    def _wrapped(request: HttpRequest, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"detail": "authentication_required"}, status=401)
        return view(request, *args, **kwargs)

    return _wrapped


def _owned_boxer(user, pk: int) -> Boxer:
    return get_object_or_404(
        Boxer.objects.select_related(
            "gym", "postura_actual", "guardia_actual"
        ).prefetch_related("golpes_preferidos"),
        pk=pk,
        gym__manager=user,
    )


def _stat_row(key: str, value: int, *, label: str | None = None) -> dict:
    return {
        "key": key,
        "label": label or key.replace("_", " ").title(),
        "value": int(value),
        "max": 100,
    }


def _habilidad_item(entry, *, kind_bucket: str) -> dict:
    normalized = normalize_habilidad_entry(entry, kind_bucket=kind_bucket)
    slug = normalized["slug"]
    costo = normalized["costo_energia"]
    if kind_bucket == "combos":
        catalog = _COMBO_BY_SLUG.get(slug)
        nombre = catalog["nombre"] if catalog else slug.replace("_", " ").title()
        steps = catalog.get("steps", []) if catalog else []
        kind = "combo"
        detail = f"Pasos: {' → '.join(steps)}" if steps else ""
    else:
        catalog = _TECH_BY_SLUG.get(slug)
        nombre = catalog["nombre"] if catalog else slug.replace("_", " ").title()
        tech_kind = (
            catalog["kind"]
            if catalog
            else ("defense" if kind_bucket == "defensas" else "punch")
        )
        kind = tech_kind
        detail = {
            "punch": "Golpe base del arsenal.",
            "evasion": "Esquiva / movimiento defensivo.",
            "defense": "Bloqueo o clinch defensivo.",
        }.get(tech_kind, "")
    return {
        "slug": slug,
        "nombre": nombre,
        "kind": kind,
        "bucket": kind_bucket,
        "costo_energia": costo,
        "energy_cost": f"Costo energía: {costo}",
        "description": detail,
    }


@api_login_required
@require_GET
def api_boxer_profile(request: HttpRequest, pk: int) -> HttpResponse:
    """
    Profile payload for the React BoxerProfile island.

    Primary (Base), simulation/derived attrs, postura, guardia, and habilidades
    with numeric ``costo_energia``.
    """
    boxer = _owned_boxer(request.user, pk)
    hab = boxer.habilidades_especiales or {}
    primary_labels = {
        "fuerza": "Fuerza",
        "agilidad": "Agilidad",
        "vitalidad": "Vitalidad",
    }
    derived_labels = {
        "daño": "Daño",
        "defensa": "Defensa",
        "velocidad": "Velocidad",
        "equilibrio": "Equilibrio",
        "resistencia": "Resistencia",
    }

    habilidades = []
    for entry in hab.get("combos") or []:
        habilidades.append(_habilidad_item(entry, kind_bucket="combos"))
    for entry in hab.get("defensas") or []:
        habilidades.append(_habilidad_item(entry, kind_bucket="defensas"))
    for entry in hab.get("tecnicas") or []:
        habilidades.append(_habilidad_item(entry, kind_bucket="tecnicas"))

    foto_url = None
    if boxer.foto:
        try:
            foto_url = request.build_absolute_uri(boxer.foto.url)
        except ValueError:
            foto_url = None

    return JsonResponse(
        {
            "id": boxer.pk,
            "nombre": boxer.nombre,
            "apodo": boxer.apodo or "",
            "display_name": boxer.display_name,
            "foto_url": foto_url,
            "categoria_peso": boxer.categoria_peso,
            "categoria_peso_label": boxer.get_categoria_peso_display(),
            "postura_combate": boxer.postura_combate,
            "postura_combate_label": boxer.get_postura_combate_display(),
            "postura_actual_id": boxer.postura_actual_id,
            "guardia_preferida": boxer.guardia_preferida,
            "guardia_preferida_label": boxer.get_guardia_preferida_display(),
            "guardia_actual_id": boxer.guardia_actual_id,
            "golpes_preferidos": [
                {
                    "id": g.pk,
                    "nombre": g.nombre,
                    "costo_energia": g.costo_energia,
                    "daño_base": g.daño_base,
                }
                for g in boxer.golpes_preferidos.all()
            ],
            "primary": [
                _stat_row(k, getattr(boxer, k), label=primary_labels[k])
                for k in PRIMARY_FIELDS
            ],
            "primary_label": "Base",
            "simulation": [
                _stat_row(k, getattr(boxer, k), label=derived_labels[k])
                for k in DERIVED_FIELDS
            ],
            "training_levels": {
                "daño": boxer.nivel_entrenamiento_daño,
                "velocidad": boxer.nivel_entrenamiento_velocidad,
                "resistencia": boxer.nivel_entrenamiento_resistencia,
                "defensa": boxer.nivel_entrenamiento_defensa,
                "equilibrio": boxer.nivel_entrenamiento_equilibrio,
            },
            "habilidades": habilidades,
            "status": {
                "energia": boxer.energia,
                "moral": boxer.moral,
                "salud": boxer.salud,
                "estado": boxer.estado,
                "estado_label": boxer.get_estado_display(),
            },
            "record": boxer.record_display,
        }
    )
