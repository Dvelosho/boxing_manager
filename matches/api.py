"""JSON API for PreCombatSetup (PASO 6)."""

from __future__ import annotations

import json
from functools import wraps

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from boxers.api import (
    _combat_catalog,
    _golpe_card,
    _guardia_card,
    _postura_card,
)
from boxers.models import Boxer, ConfiguracionCombate, Golpe, Guardia, Postura
from matches.services import apply_style_percent_mods, net_style_modifier_summary

from .models import Match, MatchStatus


def api_login_required(view):
    @wraps(view)
    def _wrapped(request: HttpRequest, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"detail": "authentication_required"}, status=401)
        return view(request, *args, **kwargs)

    return _wrapped


def _owned_boxers_in_match(user, match: Match) -> list[Boxer]:
    owned = []
    for boxer in (match.boxer_a, match.boxer_b):
        if boxer.gym.manager_id == user.pk:
            owned.append(boxer)
    return owned


def _match_for_manager(user, pk: int) -> Match | None:
    try:
        match = Match.objects.select_related(
            "boxer_a",
            "boxer_a__gym",
            "boxer_a__gym__manager",
            "boxer_a__guardia_actual",
            "boxer_a__postura_actual",
            "boxer_b",
            "boxer_b__gym",
            "boxer_b__gym__manager",
            "boxer_b__guardia_actual",
            "boxer_b__postura_actual",
        ).prefetch_related(
            "boxer_a__golpes_preferidos",
            "boxer_b__golpes_preferidos",
        ).get(pk=pk)
    except Match.DoesNotExist:
        return None
    if user.pk not in match.managers_involved() and not user.is_staff:
        return None
    return match


def _config_payload(cfg: ConfiguracionCombate) -> dict:
    return {
        "id": cfg.pk,
        "boxeador_id": cfg.boxeador_id,
        "combate_id": cfg.combate_id,
        "guardia_elegida": _guardia_card(cfg.guardia_elegida),
        "postura_elegida": _postura_card(cfg.postura_elegida),
        "golpe_1": _golpe_card(cfg.golpe_1) if cfg.golpe_1_id else None,
        "golpe_2": _golpe_card(cfg.golpe_2) if cfg.golpe_2_id else None,
        "fecha_configuracion": cfg.fecha_configuracion.isoformat(),
        "locked": True,
        "net_modifiers": net_style_modifier_summary(
            cfg.guardia_elegida, cfg.postura_elegida
        ),
    }


def _defaults_from_boxer(boxer: Boxer) -> dict:
    golpes = list(boxer.golpes_preferidos.all()[:2])
    return {
        "guardia_actual_id": boxer.guardia_actual_id,
        "postura_actual_id": boxer.postura_actual_id,
        "golpes_preferidos": [_golpe_card(g) for g in golpes],
        "golpe_1_id": golpes[0].pk if len(golpes) > 0 else None,
        "golpe_2_id": golpes[1].pk if len(golpes) > 1 else None,
    }


def _boxer_slot(boxer: Boxer, match: Match, configs: dict[int, ConfiguracionCombate]) -> dict:
    cfg = configs.get(boxer.pk)
    return {
        "id": boxer.pk,
        "display_name": boxer.display_name,
        "nombre": boxer.nombre,
        "defaults": _defaults_from_boxer(boxer),
        "config": _config_payload(cfg) if cfg else None,
        "locked": cfg is not None,
    }


@ensure_csrf_cookie
@api_login_required
@require_http_methods(["GET", "POST"])
def api_precombat(request: HttpRequest, pk: int) -> HttpResponse:
    """
    Pre-fight setup for a scheduled match.

    GET: catalog + owned boxers + existing locked configs.
    POST: Confirm → create immutable ConfiguracionCombate.
    """
    match = _match_for_manager(request.user, pk)
    if match is None:
        # Hide existence from non-owners.
        return JsonResponse({"detail": "not_found"}, status=404)

    owned = _owned_boxers_in_match(request.user, match)
    if not owned and not request.user.is_staff:
        return JsonResponse({"detail": "no_owned_boxer"}, status=403)

    configs = {
        c.boxeador_id: c
        for c in ConfiguracionCombate.objects.filter(combate=match)
        .select_related(
            "guardia_elegida",
            "postura_elegida",
            "golpe_1",
            "golpe_2",
        )
    }

    if request.method == "GET":
        boxers_payload = [_boxer_slot(b, match, configs) for b in owned]
        if request.user.is_staff and not boxers_payload:
            boxers_payload = [
                _boxer_slot(match.boxer_a, match, configs),
                _boxer_slot(match.boxer_b, match, configs),
            ]
        return JsonResponse(
            {
                "match": {
                    "id": match.pk,
                    "status": match.status,
                    "status_label": match.get_status_display(),
                    "match_type": match.match_type,
                    "match_type_label": match.get_match_type_display(),
                    "scheduled_date": match.scheduled_date.isoformat(),
                    "boxer_a": {
                        "id": match.boxer_a_id,
                        "display_name": match.boxer_a.display_name,
                    },
                    "boxer_b": {
                        "id": match.boxer_b_id,
                        "display_name": match.boxer_b.display_name,
                    },
                    "detail_url": reverse("matches:detail", kwargs={"pk": match.pk}),
                    "is_pending": match.status == MatchStatus.PENDING,
                },
                "boxers": boxers_payload,
                "catalog": _combat_catalog(),
            }
        )

    # POST — Confirm
    if match.status != MatchStatus.PENDING:
        return JsonResponse(
            {"detail": "match_not_pending"},
            status=400,
        )

    try:
        body = json.loads(request.body.decode("utf-8") or "{}")
    except (TypeError, ValueError, UnicodeDecodeError):
        return JsonResponse({"detail": "invalid_json"}, status=400)
    if not isinstance(body, dict):
        return JsonResponse({"detail": "invalid_json"}, status=400)

    try:
        boxeador_id = int(body["boxeador_id"])
        guardia_id = int(body["guardia_elegida_id"])
        postura_id = int(body["postura_elegida_id"])
        golpe_1_id = int(body["golpe_1_id"])
        golpe_2_id = int(body["golpe_2_id"])
    except (KeyError, TypeError, ValueError):
        return JsonResponse(
            {
                "detail": "validation_error",
                "errors": {
                    "__all__": [
                        "Se requieren boxeador_id, guardia_elegida_id, "
                        "postura_elegida_id, golpe_1_id y golpe_2_id."
                    ]
                },
            },
            status=400,
        )

    if golpe_1_id == golpe_2_id:
        return JsonResponse(
            {
                "detail": "validation_error",
                "errors": {"golpe_2_id": ["Los dos golpes deben ser distintos."]},
            },
            status=400,
        )

    owned_ids = {b.pk for b in owned}
    if boxeador_id not in owned_ids and not request.user.is_staff:
        return JsonResponse({"detail": "boxer_not_owned"}, status=403)
    if boxeador_id not in (match.boxer_a_id, match.boxer_b_id):
        return JsonResponse({"detail": "boxer_not_in_match"}, status=400)

    if boxeador_id in configs:
        return JsonResponse(
            {
                "detail": "already_configured",
                "config": _config_payload(configs[boxeador_id]),
            },
            status=409,
        )

    boxeador = match.boxer_a if boxeador_id == match.boxer_a_id else match.boxer_b
    guardia = get_object_or_404(Guardia, pk=guardia_id)
    postura = get_object_or_404(Postura, pk=postura_id)
    golpe_1 = get_object_or_404(Golpe, pk=golpe_1_id)
    golpe_2 = get_object_or_404(Golpe, pk=golpe_2_id)

    cfg = ConfiguracionCombate(
        boxeador=boxeador,
        combate=match,
        guardia_elegida=guardia,
        postura_elegida=postura,
        golpe_1=golpe_1,
        golpe_2=golpe_2,
    )
    try:
        cfg.full_clean()
        with transaction.atomic():
            cfg.save()
    except ValidationError as exc:
        errors = getattr(exc, "message_dict", None) or {
            "__all__": list(getattr(exc, "messages", [str(exc)]))
        }
        return JsonResponse(
            {"detail": "validation_error", "errors": errors}, status=400
        )
    except IntegrityError:
        existing = ConfiguracionCombate.objects.select_related(
            "guardia_elegida", "postura_elegida", "golpe_1", "golpe_2"
        ).get(boxeador_id=boxeador_id, combate=match)
        return JsonResponse(
            {
                "detail": "already_configured",
                "config": _config_payload(existing),
            },
            status=409,
        )

    cfg = ConfiguracionCombate.objects.select_related(
        "guardia_elegida", "postura_elegida", "golpe_1", "golpe_2"
    ).get(pk=cfg.pk)
    return JsonResponse({"config": _config_payload(cfg)}, status=201)
