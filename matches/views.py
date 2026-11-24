"""Match schedule, detail, simulate, and live fight views."""

from __future__ import annotations

import os

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models import Q
from django.http import HttpRequest, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_http_methods

from .forms import ScheduleMatchForm
from .models import Match, MatchStatus
from .services import (
    delete_scheduled_match,
    schedule_match,
    simulate_and_complete,
    upcoming_for_manager,
)


def _manager_can_see(user, match: Match) -> bool:
    return user.pk in match.managers_involved() or user.is_staff


def _owned_match(user, pk: int) -> Match:
    match = get_object_or_404(
        Match.objects.select_related(
            "boxer_a",
            "boxer_a__gym",
            "boxer_a__gym__manager",
            "boxer_b",
            "boxer_b__gym",
            "boxer_b__gym__manager",
            "winner",
        ),
        pk=pk,
    )
    if not _manager_can_see(user, match):
        raise PermissionDenied("No tienes acceso a este combate.")
    return match


@login_required
def match_list(request: HttpRequest) -> HttpResponse:
    upcoming = upcoming_for_manager(request.user, limit=20)
    recent = (
        Match.objects.filter(
            Q(boxer_a__gym__manager=request.user)
            | Q(boxer_b__gym__manager=request.user),
            status=MatchStatus.COMPLETED,
        )
        .select_related("boxer_a", "boxer_b", "winner")
        .order_by("-completed_at")[:15]
    )
    return render(
        request,
        "matches/match_list.html",
        {"upcoming": upcoming, "recent": recent},
    )


@login_required
@require_http_methods(["GET", "POST"])
def match_schedule(request: HttpRequest) -> HttpResponse:
    form = ScheduleMatchForm(request.POST or None, manager=request.user)
    if request.method == "POST" and form.is_valid():
        try:
            match = schedule_match(
                manager=request.user,
                boxer_a=form.cleaned_data["boxer_a"],
                boxer_b=form.cleaned_data["boxer_b"],
                scheduled_date=form.cleaned_data["scheduled_date"],
                match_type=form.cleaned_data["match_type"],
                instructions_a=form.cleaned_data.get("instructions_a") or [],
                simulation_seed=form.cleaned_data.get("simulation_seed") or "",
            )
        except ValidationError as exc:
            if hasattr(exc, "message_dict"):
                for key, msgs in exc.message_dict.items():
                    form.add_error(key if key in form.fields else None, msgs)
            else:
                form.add_error(None, exc.messages)
        else:
            messages.success(
                request,
                f"Combate programado: {match.boxer_a.display_name} vs "
                f"{match.boxer_b.display_name}.",
            )
            return redirect("matches:detail", pk=match.pk)

    return render(
        request,
        "matches/match_schedule.html",
        {"form": form},
    )


@login_required
def match_detail(request: HttpRequest, pk: int) -> HttpResponse:
    match = _owned_match(request.user, pk)
    from boxers.models import ConfiguracionCombate

    own_boxers = [
        b
        for b in (match.boxer_a, match.boxer_b)
        if b.gym.manager_id == request.user.pk
    ]
    configured_ids = set(
        ConfiguracionCombate.objects.filter(
            combate=match, boxeador_id__in=[b.pk for b in own_boxers]
        ).values_list("boxeador_id", flat=True)
    )
    return render(
        request,
        "matches/match_detail.html",
        {
            "match": match,
            "stats": match.fight_stats or {},
            "own_boxers": own_boxers,
            "configured_ids": configured_ids,
            "show_precombat": match.status == MatchStatus.PENDING and bool(own_boxers),
        },
    )


@login_required
def match_precombat(request: HttpRequest, pk: int) -> HttpResponse:
    """PASO 6 — React PreCombatSetup island for a scheduled match."""
    match = _owned_match(request.user, pk)
    if match.status != MatchStatus.PENDING:
        messages.info(
            request,
            "Este combate ya no admite configuración previa.",
        )
        return redirect("matches:detail", pk=match.pk)
    vite_dev = os.environ.get("VITE_DEV", "").lower() in {"1", "true", "yes"}
    return render(
        request,
        "matches/match_precombat.html",
        {
            "match": match,
            "vite_dev": vite_dev,
        },
    )


@login_required
@require_http_methods(["POST"])
def match_delete(request: HttpRequest, pk: int) -> HttpResponse:
    """Eliminar una pelea fijada (pending). Requiere confirmación en el form."""
    match = _owned_match(request.user, pk)
    confirm = (request.POST.get("confirm") or "").strip().lower()
    if confirm not in {"1", "true", "yes", "on", "eliminar"}:
        messages.error(
            request,
            "Debes confirmar la eliminación de la pelea fijada.",
        )
        return redirect("matches:detail", pk=pk)

    try:
        delete_scheduled_match(manager=request.user, match=match)
    except ValidationError as exc:
        messages.error(
            request,
            "; ".join(exc.messages) if hasattr(exc, "messages") else str(exc),
        )
        return redirect("matches:detail", pk=pk)

    messages.success(request, "Pelea fijada eliminada.")
    return redirect("matches:list")


@login_required
@require_http_methods(["POST"])
def match_simulate(request: HttpRequest, pk: int) -> HttpResponse:
    match = _owned_match(request.user, pk)

    # Only the home manager (boxer_a owner) can run the sim.
    if match.boxer_a.gym.manager_id != request.user.pk and not request.user.is_staff:
        messages.error(request, "Solo el manager local puede simular el combate.")
        return redirect("matches:detail", pk=match.pk)

    seed = (request.POST.get("seed") or "").strip() or None
    try:
        match = simulate_and_complete(match, seed=seed)
    except ValidationError as exc:
        messages.error(request, "; ".join(exc.messages) if hasattr(exc, "messages") else str(exc))
        return redirect("matches:detail", pk=pk)

    messages.success(request, "Combate simulado. Mira el asalto en vivo.")
    return redirect("matches:live", pk=match.pk)


@login_required
def match_live(request: HttpRequest, pk: int) -> HttpResponse:
    """Live / simulated fight UI — plays back the stored round_log with JS."""
    match = _owned_match(request.user, pk)

    if match.status != MatchStatus.COMPLETED or not match.round_log:
        messages.info(request, "Simula el combate primero para verlo en vivo.")
        return redirect("matches:detail", pk=match.pk)

    fight_data = {
        "match_id": match.pk,
        "boxer_a": {
            "id": match.boxer_a_id,
            "name": match.boxer_a.display_name,
        },
        "boxer_b": {
            "id": match.boxer_b_id,
            "name": match.boxer_b.display_name,
        },
        "round_log": match.round_log,
        "fight_stats": match.fight_stats,
        "result_method": match.result_method,
        "result_method_display": match.get_result_method_display(),
        "winner_id": match.winner_id,
        "winner_name": match.winner.display_name if match.winner_id else None,
        "score_a": match.score_a,
        "score_b": match.score_b,
        "chauch_awarded": str(match.chauch_awarded),
        "match_type": match.get_match_type_display(),
    }
    return render(
        request,
        "matches/match_live.html",
        {
            "match": match,
            "fight_data": fight_data,
        },
    )
