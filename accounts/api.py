"""JSON API for the React dashboard island (week calendar + gym card)."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from functools import wraps
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db.models import Q
from django.http import HttpRequest, JsonResponse
from django.urls import reverse
from django.views.decorators.http import require_GET

from boxers.models import ConfiguracionCombate
from gyms.models import Gym
from matches.models import Match, MatchStatus

# Fight-night display time until Match gets a real time field.
DEFAULT_FIGHT_TIME = time(20, 0)


def api_login_required(view):
    """Return JSON 401 instead of an HTML login redirect."""

    @wraps(view)
    def _wrapped(request: HttpRequest, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"detail": "authentication_required"}, status=401)
        return view(request, *args, **kwargs)

    return _wrapped


def _week_start_monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _parse_week_start(raw: str | None, *, today: date) -> date:
    if not raw:
        return _week_start_monday(today)
    try:
        parsed = date.fromisoformat(raw)
    except ValueError:
        return _week_start_monday(today)
    return _week_start_monday(parsed)


def _manager_today(user) -> date:
    tz_name = (getattr(user, "timezone", None) or "").strip() or "Europe/Madrid"
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        tz = ZoneInfo("Europe/Madrid")
    return datetime.now(tz).date()


def _boxer_payload(boxer) -> dict:
    return {
        "id": boxer.pk,
        "nombre": boxer.nombre,
        "apodo": boxer.apodo or "",
        "display_name": boxer.display_name,
        "gym_id": boxer.gym_id,
        "gym_nombre": boxer.gym.nombre if boxer.gym_id else "",
    }


@api_login_required
@require_GET
def api_dashboard(request: HttpRequest) -> JsonResponse:
    """
    Dashboard bootstrap payload for the React island.

    Returns the manager's primary gym (for the pixel gym card) plus scheduled
    matches/events for the requested ISO week (Monday–Sunday).
    """
    user = request.user
    today = _manager_today(user)
    week_start = _parse_week_start(request.GET.get("week_start"), today=today)
    week_end = week_start + timedelta(days=6)

    gym = (
        Gym.objects.filter(manager=user)
        .order_by("nombre")
        .first()
    )
    gym_payload = None
    if gym is not None:
        logo_url = None
        if gym.logo:
            try:
                logo_url = request.build_absolute_uri(gym.logo.url)
            except ValueError:
                logo_url = None
        gym_payload = {
            "id": gym.pk,
            "nombre": gym.nombre,
            "ubicacion": gym.ubicacion or "",
            "nivel": gym.nivel,
            "logo_url": logo_url,
            "detail_url": reverse("gyms:detail", kwargs={"pk": gym.pk}),
        }

    matches = list(
        Match.objects.filter(
            Q(boxer_a__gym__manager=user) | Q(boxer_b__gym__manager=user),
            scheduled_date__gte=week_start,
            scheduled_date__lte=week_end,
        )
        .select_related("boxer_a", "boxer_b", "boxer_a__gym", "boxer_b__gym")
        .order_by("scheduled_date", "id")
    )

    configured_pairs = {
        (c.combate_id, c.boxeador_id)
        for c in ConfiguracionCombate.objects.filter(
            combate_id__in=[m.pk for m in matches]
        ).only("combate_id", "boxeador_id")
    }

    events = []
    for match in matches:
        a_owned = match.boxer_a.gym.manager_id == user.id
        b_owned = match.boxer_b.gym.manager_id == user.id
        if a_owned and not b_owned:
            own, opponent = match.boxer_a, match.boxer_b
        elif b_owned and not a_owned:
            own, opponent = match.boxer_b, match.boxer_a
        else:
            # Both (or neither) owned — treat A as "own" for tooltip.
            own, opponent = match.boxer_a, match.boxer_b

        own_configured = (match.pk, own.pk) in configured_pairs
        is_pending = match.status == MatchStatus.PENDING
        events.append(
            {
                "id": match.pk,
                "kind": "match",
                "date": match.scheduled_date.isoformat(),
                "time": DEFAULT_FIGHT_TIME.strftime("%H:%M"),
                "match_type": match.match_type,
                "match_type_label": match.get_match_type_display(),
                "status": match.status,
                "status_label": match.get_status_display(),
                "own_boxer": _boxer_payload(own),
                "opponent": _boxer_payload(opponent),
                "boxer_a": _boxer_payload(match.boxer_a),
                "boxer_b": _boxer_payload(match.boxer_b),
                "url": reverse("matches:detail", kwargs={"pk": match.pk}),
                "precombat_url": reverse(
                    "matches:precombat", kwargs={"pk": match.pk}
                ),
                "config_locked": own_configured,
                "needs_setup": is_pending and not own_configured,
            }
        )

    days = []
    for offset in range(7):
        day = week_start + timedelta(days=offset)
        day_events = [e for e in events if e["date"] == day.isoformat()]
        days.append(
            {
                "date": day.isoformat(),
                "weekday": day.strftime("%a"),
                "day": day.day,
                "is_today": day == today,
                "has_fight": bool(day_events),
                "events": day_events,
            }
        )

    return JsonResponse(
        {
            "today": today.isoformat(),
            "week_start": week_start.isoformat(),
            "week_end": week_end.isoformat(),
            "gym": gym_payload,
            "days": days,
            "events": events,
        }
    )
