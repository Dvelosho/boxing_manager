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
)

# Short energy-cost blurbs for habilidades (catalog has no numeric cost yet).
_COMBO_BY_SLUG = {c["slug"]: c for c in COMBO_CATALOG}
_TECH_BY_SLUG = {t["slug"]: t for t in TECHNIQUE_CATALOG}

_ENERGY_BY_KIND = {
    "punch": "Gasto bajo de energía por golpe.",
    "evasion": "Gasto medio — pie rápido.",
    "defense": "Gasto bajo — conserva resistencia.",
    "combo": "Gasto alto — secuencia completa.",
}


def api_login_required(view):
    @wraps(view)
    def _wrapped(request: HttpRequest, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"detail": "authentication_required"}, status=401)
        return view(request, *args, **kwargs)

    return _wrapped


def _owned_boxer(user, pk: int) -> Boxer:
    return get_object_or_404(
        Boxer.objects.select_related("gym"),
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


def _habilidad_item(slug: str, *, kind_bucket: str) -> dict:
    if kind_bucket == "combos":
        entry = _COMBO_BY_SLUG.get(slug)
        nombre = entry["nombre"] if entry else slug.replace("_", " ").title()
        steps = entry.get("steps", []) if entry else []
        energy = _ENERGY_BY_KIND["combo"]
        kind = "combo"
        detail = f"Pasos: {' → '.join(steps)}" if steps else ""
    else:
        entry = _TECH_BY_SLUG.get(slug)
        nombre = entry["nombre"] if entry else slug.replace("_", " ").title()
        tech_kind = entry["kind"] if entry else ("defense" if kind_bucket == "defensas" else "punch")
        energy = _ENERGY_BY_KIND.get(tech_kind, _ENERGY_BY_KIND["punch"])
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
        "energy_cost": energy,
        "description": detail,
    }


@api_login_required
@require_GET
def api_boxer_profile(request: HttpRequest, pk: int) -> HttpResponse:
    """
    Profile payload for the React BoxerProfile island.

    Primary (Base), simulation/derived attrs, postura, and habilidades with
    short energy-cost descriptions.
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
        "resistencia": "Resistencia",
        "velocidad": "Velocidad",
        "tenacidad": "Tenacidad",
        "equilibrio": "Equilibrio",
        "iniciativa": "Iniciativa",
    }

    habilidades = []
    for slug in hab.get("combos") or []:
        habilidades.append(_habilidad_item(str(slug), kind_bucket="combos"))
    for slug in hab.get("defensas") or []:
        habilidades.append(_habilidad_item(str(slug), kind_bucket="defensas"))
    for slug in hab.get("tecnicas") or []:
        # Skip punches already implied; still list for completeness under técnicas.
        habilidades.append(_habilidad_item(str(slug), kind_bucket="tecnicas"))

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
