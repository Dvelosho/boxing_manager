"""JSON API for the React BoxerProfile island."""

from __future__ import annotations

import json
from functools import wraps

from django.core.exceptions import ValidationError
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .models import (
    COMBO_CATALOG,
    DERIVED_FIELDS,
    MAX_GOLPES_PREFERIDOS,
    PRIMARY_FIELDS,
    TECHNIQUE_CATALOG,
    Boxer,
    Golpe,
    Guardia,
    Postura,
    normalize_habilidad_entry,
)

_COMBO_BY_SLUG = {c["slug"]: c for c in COMBO_CATALOG}
_TECH_BY_SLUG = {t["slug"]: t for t in TECHNIQUE_CATALOG}

# Human-readable formula strings for secondary tooltips (PASO 5).
DERIVED_FORMULA_TOOLTIPS = {
    "daño": "daño = fuerza × 1.0 + entrenamiento",
    "velocidad": "velocidad = agilidad × 1.0 + entrenamiento",
    "equilibrio": "equilibrio = agilidad × 0.5 + entrenamiento",
    "resistencia": "resistencia = vitalidad × 1.0 + entrenamiento",
    "defensa": "defensa = fuerza × 0.5 + vitalidad × 0.5 + entrenamiento",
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
        Boxer.objects.select_related(
            "gym", "postura_actual", "guardia_actual"
        ).prefetch_related("golpes_preferidos"),
        pk=pk,
        gym__manager=user,
    )


def _stat_row(
    key: str,
    value: int,
    *,
    label: str | None = None,
    formula: str | None = None,
) -> dict:
    row = {
        "key": key,
        "label": label or key.replace("_", " ").title(),
        "value": int(value),
        "max": 100,
    }
    if formula:
        row["formula"] = formula
    return row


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


def _pct_label(value: float) -> str:
    pct = int(round(float(value) * 100))
    if pct == 0:
        return "0%"
    return f"+{pct}%" if pct > 0 else f"{pct}%"


def _style_mods_summary(*, bonificacion: dict, penalizacion: dict) -> str:
    parts = []
    for attr, val in bonificacion.items():
        if val:
            parts.append(f"{attr} {_pct_label(val)}")
    for attr, val in penalizacion.items():
        if val:
            parts.append(f"{attr} −{int(round(float(val) * 100))}%")
    return ", ".join(parts) if parts else "Sin modificadores"


def _guardia_card(g: Guardia) -> dict:
    return {
        "id": g.pk,
        "nombre": g.nombre,
        "descripcion": g.descripcion,
        "descripcion_ventajas": g.descripcion_ventajas,
        "descripcion_desventajas": g.descripcion_desventajas,
        "bonificacion_daño": g.bonificacion_daño,
        "bonificacion_velocidad": g.bonificacion_velocidad,
        "bonificacion_defensa": g.bonificacion_defensa,
        "penalizacion_daño": g.penalizacion_daño,
        "penalizacion_velocidad": g.penalizacion_velocidad,
        "penalizacion_defensa": g.penalizacion_defensa,
        "mods_summary": _style_mods_summary(
            bonificacion={
                "daño": g.bonificacion_daño,
                "velocidad": g.bonificacion_velocidad,
                "defensa": g.bonificacion_defensa,
            },
            penalizacion={
                "daño": g.penalizacion_daño,
                "velocidad": g.penalizacion_velocidad,
                "defensa": g.penalizacion_defensa,
            },
        ),
    }


def _postura_card(p: Postura) -> dict:
    return {
        "id": p.pk,
        "nombre": p.nombre,
        "descripcion": p.descripcion,
        "descripcion_ventajas": p.descripcion_ventajas,
        "descripcion_desventajas": p.descripcion_desventajas,
        "bonificacion_daño": p.bonificacion_daño,
        "bonificacion_velocidad": p.bonificacion_velocidad,
        "bonificacion_defensa": p.bonificacion_defensa,
        "penalizacion_daño": p.penalizacion_daño,
        "penalizacion_velocidad": p.penalizacion_velocidad,
        "penalizacion_defensa": p.penalizacion_defensa,
        "mods_summary": _style_mods_summary(
            bonificacion={
                "daño": p.bonificacion_daño,
                "velocidad": p.bonificacion_velocidad,
                "defensa": p.bonificacion_defensa,
            },
            penalizacion={
                "daño": p.penalizacion_daño,
                "velocidad": p.penalizacion_velocidad,
                "defensa": p.penalizacion_defensa,
            },
        ),
    }


def _golpe_card(g: Golpe) -> dict:
    return {
        "id": g.pk,
        "nombre": g.nombre,
        "descripcion": g.descripcion,
        "costo_energia": g.costo_energia,
        "daño_base": g.daño_base,
        "velocidad_ejecucion": g.velocidad_ejecucion,
        "probabilidad_acierto": g.probabilidad_acierto,
    }


def _combat_catalog() -> dict:
    return {
        "guardias": [_guardia_card(g) for g in Guardia.objects.all()],
        "posturas": [_postura_card(p) for p in Postura.objects.all()],
        "golpes": [_golpe_card(g) for g in Golpe.objects.all()],
        "max_golpes_preferidos": MAX_GOLPES_PREFERIDOS,
    }


def build_boxer_profile_payload(request: HttpRequest, boxer: Boxer) -> dict:
    """Profile payload for GET / PATCH responses."""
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
    training_levels = {
        "daño": boxer.nivel_entrenamiento_daño,
        "velocidad": boxer.nivel_entrenamiento_velocidad,
        "resistencia": boxer.nivel_entrenamiento_resistencia,
        "defensa": boxer.nivel_entrenamiento_defensa,
        "equilibrio": boxer.nivel_entrenamiento_equilibrio,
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

    simulation = []
    for key in DERIVED_FIELDS:
        base_formula = DERIVED_FORMULA_TOOLTIPS[key]
        nivel = training_levels.get(key, 0)
        formula = f"{base_formula} (nivel {nivel})"
        simulation.append(
            _stat_row(
                key,
                getattr(boxer, key),
                label=derived_labels[key],
                formula=formula,
            )
        )

    return {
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
            _golpe_card(g) for g in boxer.golpes_preferidos.all()
        ],
        "primary": [
            _stat_row(k, getattr(boxer, k), label=primary_labels[k])
            for k in PRIMARY_FIELDS
        ],
        "primary_label": "Base",
        "simulation": simulation,
        "training_levels": training_levels,
        "habilidades": habilidades,
        "catalog": _combat_catalog(),
        "status": {
            "energia": boxer.energia,
            "moral": boxer.moral,
            "salud": boxer.salud,
            "estado": boxer.estado,
            "estado_label": boxer.get_estado_display(),
        },
        "record": boxer.record_display,
    }


def _apply_style_patch(boxer: Boxer, body: dict) -> None:
    """Update guardia_actual / postura_actual / golpes_preferidos from JSON body."""
    if "guardia_actual_id" in body:
        gid = body["guardia_actual_id"]
        if gid is None:
            boxer.guardia_actual = None
        else:
            boxer.guardia_actual = get_object_or_404(Guardia, pk=int(gid))
    if "postura_actual_id" in body:
        pid = body["postura_actual_id"]
        if pid is None:
            boxer.postura_actual = None
        else:
            boxer.postura_actual = get_object_or_404(Postura, pk=int(pid))
    boxer.full_clean()
    boxer.save()

    if "golpes_preferidos" in body:
        raw = body["golpes_preferidos"]
        if not isinstance(raw, list):
            raise ValidationError(
                {"golpes_preferidos": "Debe ser una lista de IDs."}
            )
        ids = [int(x) for x in raw]
        if len(ids) != len(set(ids)):
            raise ValidationError(
                {"golpes_preferidos": "No repitas el mismo golpe."}
            )
        if len(ids) > MAX_GOLPES_PREFERIDOS:
            raise ValidationError(
                {
                    "golpes_preferidos": (
                        f"Máximo {MAX_GOLPES_PREFERIDOS} golpes preferidos."
                    )
                }
            )
        golpes = list(Golpe.objects.filter(pk__in=ids))
        if len(golpes) != len(ids):
            raise ValidationError(
                {"golpes_preferidos": "Uno o más golpes no existen."}
            )
        # Preserve request order.
        by_id = {g.pk: g for g in golpes}
        ordered = [by_id[i] for i in ids]
        boxer.set_golpes_preferidos(ordered)


@ensure_csrf_cookie
@api_login_required
@require_http_methods(["GET", "PATCH"])
def api_boxer_profile(request: HttpRequest, pk: int) -> HttpResponse:
    """
    Profile payload for the React BoxerProfile island.

    GET: primaries, secondaries (with formula tooltips), catalog, style picks.
    PATCH: update ``guardia_actual_id``, ``postura_actual_id``, ``golpes_preferidos``.
    """
    boxer = _owned_boxer(request.user, pk)

    if request.method == "GET":
        return JsonResponse(build_boxer_profile_payload(request, boxer))

    try:
        body = json.loads(request.body.decode("utf-8") or "{}")
    except (TypeError, ValueError, UnicodeDecodeError):
        return JsonResponse({"detail": "invalid_json"}, status=400)
    if not isinstance(body, dict):
        return JsonResponse({"detail": "invalid_json"}, status=400)

    try:
        _apply_style_patch(boxer, body)
    except ValidationError as exc:
        errors = getattr(exc, "message_dict", None) or {
            "__all__": list(getattr(exc, "messages", [str(exc)]))
        }
        return JsonResponse(
            {"detail": "validation_error", "errors": errors}, status=400
        )
    except (TypeError, ValueError) as exc:
        return JsonResponse({"detail": str(exc)}, status=400)

    boxer = _owned_boxer(request.user, pk)
    return JsonResponse(build_boxer_profile_payload(request, boxer))
