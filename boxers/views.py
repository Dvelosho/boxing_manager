"""Boxer create / summary / detail views for managers."""

from __future__ import annotations

import math

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.http import HttpRequest, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_http_methods

from gyms.models import Gym

from matches.services import history_for_boxer

from .forms import BoxerCreateForm
from .models import CORE_SKILL_FIELDS, CREATION_SKILL_POOL, Boxer
from .services import create_boxer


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
    labels = list(CORE_SKILL_FIELDS)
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

    return render(
        request,
        "boxers/boxer_create.html",
        {
            "form": form,
            "gym": gym,
            "skill_fields": CORE_SKILL_FIELDS,
            "pool_required": CREATION_SKILL_POOL,
        },
    )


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
    """Per-boxer profile: data, radar, fight history, training link, state."""
    boxer = _owned_boxer(request.user, pk)
    fight_history = history_for_boxer(boxer, limit=15)
    return render(
        request,
        "boxers/boxer_detail.html",
        {
            "boxer": boxer,
            "skills": boxer.skill_radar,
            "radar": _radar_svg_points(boxer.skill_radar),
            "fight_history": fight_history,
            "physical": {
                "fuerza": boxer.fuerza,
                "vitalidad": boxer.vitalidad,
                "velocidad": boxer.velocidad,
                "agilidad": boxer.agilidad,
            },
            "status": {
                "energia": boxer.energia,
                "moral": boxer.moral,
                "salud": boxer.salud,
            },
        },
    )
