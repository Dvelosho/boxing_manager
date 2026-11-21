"""Weekly planner UI — calendar + HTML5 drag-and-drop session placement."""

from __future__ import annotations

from datetime import datetime, timedelta

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.http import HttpRequest, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_http_methods, require_POST

from boxers.models import (
    COMBO_CATALOG,
    PHYSICAL_FIELDS,
    TRAINABLE_DERIVED_FIELDS,
    TECHNIQUE_CATALOG,
    Boxer,
)
from gyms.models import Gym

from .forms import TrainingSessionForm
from .models import Intensity, SessionType, TrainingSession
from .services import (
    DEFAULT_MANAGER_TIMEZONE,
    WEEKLY_SPARRING_LIMIT,
    add_session,
    collect_overtraining_alerts,
    compute_expected_impacts,
    default_window_for_day,
    ensure_weekly_plan,
    manager_timezone_name,
    remove_session,
    week_start_for,
)


def _owned_boxer(user, pk: int) -> Boxer:
    return get_object_or_404(
        Boxer.objects.select_related("gym", "gym__manager"),
        pk=pk,
        gym__manager=user,
    )


def _owned_gym(user, pk: int) -> Gym:
    return get_object_or_404(Gym, pk=pk, manager=user)


def _parse_week_start(raw: str | None):
    if not raw:
        return week_start_for(timezone.localdate())
    try:
        d = datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError:
        return week_start_for(timezone.localdate())
    return week_start_for(d)


def _planner_url(boxer_id: int, week) -> str:
    return (
        f"{reverse('training:weekly', kwargs={'boxer_id': boxer_id})}"
        f"?week={week.isoformat()}"
    )


@login_required
def weekly_planner(request: HttpRequest, boxer_id: int) -> HttpResponse:
    """Weekly calendar for one boxer with palette + overtraining alerts."""
    boxer = _owned_boxer(request.user, boxer_id)
    week_start = _parse_week_start(request.GET.get("week"))
    plan = ensure_weekly_plan(boxer, week_start)
    days = list(plan.days.prefetch_related("sessions").order_by("date"))
    alerts = collect_overtraining_alerts(boxer, week_start)
    sparring_used = sum(
        1
        for d in days
        for s in d.sessions.all()
        if s.session_type == SessionType.SPARRING and s.status != "skipped"
    )

    day_cards = []
    for daily in days:
        sessions = list(daily.sessions.all())
        impact_totals: dict[str, float] = {}
        for s in sessions:
            for key, val in (s.expected_impacts or {}).items():
                if isinstance(val, (int, float)):
                    impact_totals[key] = round(impact_totals.get(key, 0) + float(val), 2)
        day_cards.append(
            {
                "daily": daily,
                "sessions": sessions,
                "impact_totals": impact_totals,
                "weekday": daily.date.strftime("%A"),
            }
        )

    form = TrainingSessionForm(
        initial={
            "day": week_start,
            "intensity": Intensity.MEDIUM,
            "start_time": "09:00",
            "end_time": "11:00",
        }
    )

    return render(
        request,
        "training/weekly_planner.html",
        {
            "boxer": boxer,
            "gym": boxer.gym,
            "plan": plan,
            "week_start": week_start,
            "week_end": week_start + timedelta(days=6),
            "prev_week": week_start - timedelta(days=7),
            "next_week": week_start + timedelta(days=7),
            "day_cards": day_cards,
            "alerts": alerts,
            "form": form,
            "session_types": SessionType.choices,
            "intensities": Intensity.choices,
            "core_skills": TRAINABLE_DERIVED_FIELDS,
            "physical_fields": PHYSICAL_FIELDS,
            "techniques": TECHNIQUE_CATALOG,
            "combos": COMBO_CATALOG,
            "sparring_used": sparring_used,
            "sparring_limit": WEEKLY_SPARRING_LIMIT,
            "manager_timezone": manager_timezone_name(request.user),
            "default_timezone": DEFAULT_MANAGER_TIMEZONE,
        },
    )


@login_required
@require_http_methods(["POST"])
def session_add(request: HttpRequest, boxer_id: int) -> HttpResponse:
    boxer = _owned_boxer(request.user, boxer_id)
    form = TrainingSessionForm(request.POST)
    wants_json = (
        request.headers.get("X-Requested-With") == "XMLHttpRequest"
        or "application/json" in request.headers.get("Accept", "")
    )
    if not form.is_valid():
        if wants_json:
            return JsonResponse({"ok": False, "errors": form.errors}, status=400)
        messages.error(request, "No se pudo planificar la sesión — revisa el formulario.")
        return redirect(
            "training:weekly",
            boxer_id=boxer.pk,
        )

    data = form.cleaned_data
    try:
        session = add_session(
            boxer=boxer,
            day=data["day"],
            session_type=data["session_type"],
            start_time=data["start_time"],
            end_time=data["end_time"],
            intensity=data["intensity"],
            focus_skill=data.get("focus_skill") or "",
            focus_technique_slug=data.get("focus_technique_slug") or "",
            focus_combo_slug=data.get("focus_combo_slug") or "",
        )
    except ValidationError as exc:
        msg = "; ".join(
            m if isinstance(m, str) else str(m)
            for messages_list in (
                exc.message_dict.values() if hasattr(exc, "message_dict") else [exc.messages]
            )
            for m in (messages_list if isinstance(messages_list, (list, tuple)) else [messages_list])
        )
        if wants_json:
            return JsonResponse({"ok": False, "error": msg}, status=400)
        messages.error(request, msg)
        return redirect(_planner_url(boxer.pk, week_start_for(data["day"])))

    week = week_start_for(session.daily_plan.date)
    if wants_json:
        return JsonResponse(
            {
                "ok": True,
                "session_id": session.pk,
                "redirect": _planner_url(boxer.pk, week),
            }
        )
    messages.success(
        request,
        f"Sesión {session.get_session_type_display()} "
        f"({session.start_time}-{session.end_time}) añadida.",
    )
    return redirect(_planner_url(boxer.pk, week))


@login_required
@require_POST
def session_drop(request: HttpRequest, boxer_id: int) -> HttpResponse:
    """
    HTML5 DnD endpoint: drop a session type onto a day.

    Expects: session_type, day (YYYY-MM-DD), optional intensity / focus fields.
    Auto-picks a free from–to window for that day.
    """
    boxer = _owned_boxer(request.user, boxer_id)
    session_type = (request.POST.get("session_type") or "").strip()
    day_raw = (request.POST.get("day") or "").strip()
    intensity = (request.POST.get("intensity") or Intensity.MEDIUM).strip()
    focus_skill = (request.POST.get("focus_skill") or "").strip()
    focus_technique_slug = (request.POST.get("focus_technique_slug") or "").strip()
    focus_combo_slug = (request.POST.get("focus_combo_slug") or "").strip()

    wants_json = request.headers.get("X-Requested-With") == "XMLHttpRequest"

    if session_type not in {c.value for c in SessionType}:
        err = "Tipo de sesión no válido."
        if wants_json:
            return JsonResponse({"ok": False, "error": err}, status=400)
        messages.error(request, err)
        return redirect("training:weekly", boxer_id=boxer.pk)

    try:
        day = datetime.strptime(day_raw, "%Y-%m-%d").date()
    except ValueError:
        err = "Fecha de día no válida."
        if wants_json:
            return JsonResponse({"ok": False, "error": err}, status=400)
        messages.error(request, err)
        return redirect("training:weekly", boxer_id=boxer.pk)

    # Sensible defaults when dragging from the palette.
    if session_type == SessionType.TECNICA and not (
        focus_skill or focus_technique_slug or focus_combo_slug
    ):
        focus_skill = "daño"
    if session_type == SessionType.FISICO and not focus_skill:
        focus_skill = "fuerza"
    if session_type == SessionType.DESCANSO:
        focus_skill = ""
        focus_technique_slug = ""
        focus_combo_slug = ""
        intensity = Intensity.MEDIUM

    plan = ensure_weekly_plan(boxer, week_start_for(day))
    daily = plan.days.get(date=day)
    start_time, end_time = default_window_for_day(daily)

    try:
        session = add_session(
            boxer=boxer,
            day=day,
            session_type=session_type,
            start_time=start_time,
            end_time=end_time,
            intensity=intensity,
            focus_skill=focus_skill,
            focus_technique_slug=focus_technique_slug,
            focus_combo_slug=focus_combo_slug,
        )
    except ValidationError as exc:
        if hasattr(exc, "message_dict"):
            msg = "; ".join(
                str(m)
                for vals in exc.message_dict.values()
                for m in (vals if isinstance(vals, (list, tuple)) else [vals])
            )
        else:
            msg = "; ".join(str(m) for m in exc.messages)
        if wants_json:
            return JsonResponse({"ok": False, "error": msg}, status=400)
        messages.error(request, msg)
        return redirect(_planner_url(boxer.pk, week_start_for(day)))

    preview = compute_expected_impacts(
        session_type=session.session_type,
        intensity=session.intensity,
        start_time=session.start_time,
        end_time=session.end_time,
        focus_skill=session.focus_skill,
        focus_technique_slug=session.focus_technique_slug,
        focus_combo_slug=session.focus_combo_slug,
        gym=boxer.gym,
    )
    if wants_json:
        return JsonResponse(
            {
                "ok": True,
                "session_id": session.pk,
                "start_time": session.start_time.strftime("%H:%M"),
                "end_time": session.end_time.strftime("%H:%M"),
                "expected_impacts": preview,
                "energy_cost": session.energy_cost,
            }
        )
    messages.success(
        request,
        f"«{session.get_session_type_display()}» "
        f"{session.start_time.strftime('%H:%M')}–{session.end_time.strftime('%H:%M')} "
        f"el {day}.",
    )
    return redirect(_planner_url(boxer.pk, week_start_for(day)))


@login_required
@require_POST
def session_delete(request: HttpRequest, boxer_id: int, session_id: int) -> HttpResponse:
    boxer = _owned_boxer(request.user, boxer_id)
    session = get_object_or_404(
        TrainingSession.objects.select_related(
            "daily_plan", "daily_plan__weekly_plan"
        ),
        pk=session_id,
        daily_plan__weekly_plan__boxer=boxer,
    )
    week = session.daily_plan.weekly_plan.week_start
    try:
        remove_session(session)
    except ValidationError as exc:
        messages.error(request, "; ".join(str(m) for m in exc.messages))
    else:
        messages.success(request, "Sesión eliminada del plan.")
    return redirect(_planner_url(boxer.pk, week))


@login_required
def gym_training_hub(request: HttpRequest, gym_id: int) -> HttpResponse:
    """Gym entry point: pick a boxer to open their weekly planner."""
    gym = _owned_gym(request.user, gym_id)
    boxers = list(gym.boxers.filter(activo=True).order_by("nombre"))
    return render(
        request,
        "training/gym_hub.html",
        {
            "gym": gym,
            "boxers": boxers,
            "manager_timezone": manager_timezone_name(request.user),
        },
    )
