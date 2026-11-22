"""Boxer create / summary / detail / delete views for managers."""

from __future__ import annotations

import math
import os

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_http_methods, require_POST

from gyms.models import Gym

from matches.services import history_for_boxer

from .api import _combat_catalog
from .forms import WEIGHT_CATEGORY_DESCRIPTIONS, BoxerCreateForm
from .models import CREATION_PRIMARY_POOL, DERIVED_FIELDS, PRIMARY_FIELDS, Boxer
from .names import random_spanish_identity
from .services import create_boxer, deactivate_boxer


def _owned_gym(user, gym_id: int) -> Gym:
    return get_object_or_404(Gym, pk=gym_id, manager=user)


def _owned_boxer(user, pk: int) -> Boxer:
    return get_object_or_404(
        Boxer.objects.select_related("gym"),
        pk=pk,
        gym__manager=user,
    )


def _radar_svg_points(skills: dict[str, int], size: int = 220) -> dict:
    """Build lightweight SVG radar geometry (no Chart.js / SPA)."""
    labels = list(DERIVED_FIELDS)
    n = len(labels)
    cx = cy = size / 2
    max_r = size * 0.38
    levels = [0.25, 0.5, 0.75, 1.0]

    def point(i: int, ratio: float) -> tuple[float, float]:
        angle = -math.pi / 2 + (2 * math.pi * i / n)
        return cx + max_r * ratio * math.cos(angle), cy + max_r * ratio * math.sin(angle)

    rings = []
    for level in levels:
        pts = [point(i, level) for i in range(n)]
        rings.append(" ".join(f"{x:.1f},{y:.1f}" for x, y in pts))

    axes = []
    label_pos = []
    for i, label in enumerate(labels):
        x, y = point(i, 1.0)
        axes.append((cx, cy, x, y))
        lx, ly = point(i, 1.18)
        label_pos.append({"label": label, "x": lx, "y": ly})

    value_pts = []
    for i, label in enumerate(labels):
        ratio = max(0, min(100, int(skills.get(label, 0)))) / 100
        value_pts.append(point(i, ratio))
    value_poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in value_pts)

    return {
        "size": size,
        "rings": rings,
        "axes": axes,
        "labels": label_pos,
        "value_poly": value_poly,
    }


@login_required
@require_http_methods(["GET", "POST"])
def boxer_create(request: HttpRequest, gym_id: int) -> HttpResponse:
    """Create the next boxer for a gym (respects capacity)."""
    gym = _owned_gym(request.user, gym_id)
    if gym.is_at_capacity:
        messages.error(
            request,
            (
                f"«{gym.nombre}» está al máximo ({gym.capacidad_maxima} boxers). "
                "Amplía la capacidad antes de fichar otro."
            ),
        )
        return redirect("gyms:detail", pk=gym.pk)

    form = BoxerCreateForm(request.POST or None, request.FILES or None)
    if request.method == "POST" and form.is_valid():
        try:
            boxer = create_boxer(
                gym=gym,
                nombre=form.cleaned_data["nombre"],
                apodo=form.cleaned_data.get("apodo") or "",
                categoria_peso=form.cleaned_data["categoria_peso"],
                skill_bonuses=form.cleaned_data["skill_bonuses"],
                postura_actual=form.cleaned_data["postura_actual"],
                guardia_actual=form.cleaned_data["guardia_actual"],
                golpes_preferidos=form.cleaned_data.get("golpes_preferidos") or None,
                foto=form.cleaned_data.get("foto"),
            )
        except ValidationError as exc:
            if hasattr(exc, "message_dict"):
                for key, msgs in exc.message_dict.items():
                    form.add_error(None if key == "gym" else key, msgs)
            else:
                form.add_error(None, exc.messages)
        else:
            messages.success(request, f"Boxer «{boxer.display_name}» creado.")
            return redirect("boxers:created", pk=boxer.pk)

    catalog = _combat_catalog()
    selected_postura_id = None
    selected_guardia_id = None
    selected_golpe_ids: list[int] = []
    if form.is_bound:
        try:
            selected_postura_id = int(form.data.get("postura_actual") or 0) or None
        except (TypeError, ValueError):
            selected_postura_id = None
        try:
            selected_guardia_id = int(form.data.get("guardia_actual") or 0) or None
        except (TypeError, ValueError):
            selected_guardia_id = None
        for raw in form.data.getlist("golpes_preferidos"):
            try:
                selected_golpe_ids.append(int(raw))
            except (TypeError, ValueError):
                continue
    else:
        selected_postura_id = form.fields["postura_actual"].initial
        selected_guardia_id = form.fields["guardia_actual"].initial

    return render(
        request,
        "boxers/boxer_create.html",
        {
            "form": form,
            "gym": gym,
            "skill_fields": PRIMARY_FIELDS,
            "pool_required": CREATION_PRIMARY_POOL,
            "catalog": catalog,
            "weight_descriptions": {
                str(key): desc for key, desc in WEIGHT_CATEGORY_DESCRIPTIONS.items()
            },
            "selected_postura_id": selected_postura_id,
            "selected_guardia_id": selected_guardia_id,
            "selected_golpe_ids": selected_golpe_ids,
        },
    )


@login_required
@require_http_methods(["GET"])
def api_random_name(request: HttpRequest) -> HttpResponse:
    """JSON: random Spanish nombre + apodo for the create form button."""
    identity = random_spanish_identity()
    return JsonResponse(identity)


@login_required
def boxer_created(request: HttpRequest, pk: int) -> HttpResponse:
    """Summary screen right after creating a boxer."""
    boxer = _owned_boxer(request.user, pk)
    return render(
        request,
        "boxers/boxer_created.html",
        {
            "boxer": boxer,
            "skills": boxer.skill_radar,
            "radar": _radar_svg_points(boxer.skill_radar),
        },
    )


@login_required
def boxer_detail(request: HttpRequest, pk: int) -> HttpResponse:
    """Per-boxer profile: React stats island, fight history, training link."""
    boxer = _owned_boxer(request.user, pk)
    fight_history = history_for_boxer(boxer, limit=15)
    vite_dev = os.environ.get("VITE_DEV", "").lower() in {"1", "true", "yes"}
    return render(
        request,
        "boxers/boxer_detail.html",
        {
            "boxer": boxer,
            "fight_history": fight_history,
            "status": {
                "energia": boxer.energia,
                "moral": boxer.moral,
                "salud": boxer.salud,
            },
            "vite_dev": vite_dev,
        },
    )


@login_required
@require_POST
def boxer_delete(request: HttpRequest, pk: int) -> HttpResponse:
    """Provisional soft-delete: set activo=False and free a gym slot."""
    boxer = _owned_boxer(request.user, pk)
    gym_id = boxer.gym_id
    if not boxer.activo:
        messages.info(request, f"«{boxer.display_name}» ya estaba eliminado de la plantilla.")
        return redirect("gyms:detail", pk=gym_id)

    try:
        deactivate_boxer(boxer)
    except ValidationError as exc:
        msg = "; ".join(exc.messages) if hasattr(exc, "messages") else str(exc)
        messages.error(request, msg)
        return redirect("boxers:detail", pk=pk)

    messages.success(
        request,
        f"Boxer «{boxer.display_name}» eliminado de la plantilla (plaza liberada).",
    )
    return redirect("gyms:detail", pk=gym_id)
