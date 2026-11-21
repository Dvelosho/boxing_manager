"""
Training planning + rest-at-21:00 resolution.

Learning speed from gym equipment is intentionally stubbed — see
``gym_learning_rate_multiplier`` TODO. Do not invent full equipment formulas here.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from boxers.models import (
    ALL_STAT_FIELDS,
    COMBO_CATALOG,
    DERIVED_FIELDS,
    PHYSICAL_FIELDS,
    PRIMARY_FIELDS,
    STAT_MIN,
    STATUS_FIELDS,
    TECHNIQUE_CATALOG,
    TRAINABLE_DERIVED_FIELDS,
    TRAINING_LEVEL_FIELDS,
    ActivityState,
    Boxer,
    habilidad_entry_slug,
    seed_habilidad_entry,
)
from gyms.models import Gym

from .models import (
    DailyPlan,
    Intensity,
    SessionStatus,
    SessionType,
    TrainingSession,
    WeeklyPlan,
)

# ---------------------------------------------------------------------------
# Rules / stubs
# ---------------------------------------------------------------------------
DEFAULT_MANAGER_TIMEZONE = "Europe/Madrid"
REST_RESOLUTION_HOUR = 21  # local manager time

SESSION_COOLDOWN_MINUTES = 60
WEEKLY_SPARRING_LIMIT = 1
OVERTRAINING_DAILY_ENERGY = 70
MIN_ENERGY_RESERVE = 20
HIGH_INTENSITY_WITHOUT_REST_ALERT = 3

# Duration floor (minutes) — short windows still cost a baseline.
MIN_SESSION_MINUTES = 30

# Energy spend by type × intensity (base; scaled by duration factor).
ENERGY_COST: dict[str, dict[str, int]] = {
    SessionType.TECNICA: {
        Intensity.LOW: 8,
        Intensity.MEDIUM: 14,
        Intensity.HIGH: 22,
    },
    SessionType.FISICO: {
        Intensity.LOW: 10,
        Intensity.MEDIUM: 18,
        Intensity.HIGH: 28,
    },
    SessionType.SPARRING: {
        Intensity.LOW: 16,
        Intensity.MEDIUM: 26,
        Intensity.HIGH: 38,
    },
    SessionType.DESCANSO: {
        Intensity.LOW: 0,
        Intensity.MEDIUM: 0,
        Intensity.HIGH: 0,
    },
}

# Flat skill/attr gains before learning-rate multiplier.
SKILL_GAIN: dict[str, dict[str, float]] = {
    SessionType.TECNICA: {
        Intensity.LOW: 0.6,
        Intensity.MEDIUM: 1.0,
        Intensity.HIGH: 1.5,
    },
    SessionType.FISICO: {
        Intensity.LOW: 0.7,
        Intensity.MEDIUM: 1.2,
        Intensity.HIGH: 1.8,
    },
    SessionType.SPARRING: {
        Intensity.LOW: 0.8,
        Intensity.MEDIUM: 1.3,
        Intensity.HIGH: 2.0,
    },
    SessionType.DESCANSO: {
        Intensity.LOW: 0,
        Intensity.MEDIUM: 0,
        Intensity.HIGH: 0,
    },
}

INJURY_RISK_PCT: dict[str, dict[str, Decimal]] = {
    SessionType.TECNICA: {
        Intensity.LOW: Decimal("1"),
        Intensity.MEDIUM: Decimal("3"),
        Intensity.HIGH: Decimal("7"),
    },
    SessionType.FISICO: {
        Intensity.LOW: Decimal("2"),
        Intensity.MEDIUM: Decimal("5"),
        Intensity.HIGH: Decimal("10"),
    },
    SessionType.SPARRING: {
        Intensity.LOW: Decimal("6"),
        Intensity.MEDIUM: Decimal("12"),
        Intensity.HIGH: Decimal("22"),
    },
    SessionType.DESCANSO: {
        Intensity.LOW: Decimal("0"),
        Intensity.MEDIUM: Decimal("0"),
        Intensity.HIGH: Decimal("0"),
    },
}

# Descanso restores energy (applied at resolution).
REST_ENERGY_RESTORE: dict[str, int] = {
    Intensity.LOW: 12,
    Intensity.MEDIUM: 20,
    Intensity.HIGH: 28,
}

# Sparring raises trainable derived training-levels (not pure formula attrs).
SPARRING_SKILL_SPREAD = ("daño", "defensa", "velocidad", "resistencia")

TECHNIQUE_SLUGS = {t["slug"] for t in TECHNIQUE_CATALOG}
COMBO_SLUGS = {c["slug"] for c in COMBO_CATALOG}
FOCUSABLE_SKILLS = set(DERIVED_FIELDS) | set(PRIMARY_FIELDS)


@dataclass
class OvertrainingAlert:
    level: str  # warning | danger
    message: str
    day: date | None = None


@dataclass
class ResolveResult:
    daily_plans: int = 0
    sessions_applied: int = 0
    injuries: int = 0
    skipped: int = 0
    details: list[str] = field(default_factory=list)


def week_start_for(d: date) -> date:
    """Return the Monday of the ISO week containing ``d``."""
    return d - timedelta(days=d.weekday())


def manager_timezone_name(user) -> str:
    """Official timezone for rest-at-21:00 (defaults to Europe/Madrid)."""
    tz = (getattr(user, "timezone", None) or "").strip()
    return tz or DEFAULT_MANAGER_TIMEZONE


def manager_tzinfo(user) -> ZoneInfo:
    name = manager_timezone_name(user)
    try:
        return ZoneInfo(name)
    except ZoneInfoNotFoundError:
        return ZoneInfo(DEFAULT_MANAGER_TIMEZONE)


def local_now_for_user(user, *, now: datetime | None = None) -> datetime:
    aware = now or timezone.now()
    if timezone.is_naive(aware):
        aware = timezone.make_aware(aware, timezone.get_current_timezone())
    return aware.astimezone(manager_tzinfo(user))


def gym_learning_rate_multiplier(gym: Gym | None) -> Decimal:
    """
    Placeholder learning-rate multiplier.

    TODO(gym-equipment): replace this stub with a real formula based on gym
    equipment / facilities / quality. Do NOT invent full equipment math here —
    keep returning a flat multiplier until that system exists.
    """
    # Intentionally ignore gym equipment catalogs for now.
    _ = gym  # reserved for future equipment hooks
    return Decimal("1.00")


def _duration_minutes(start: time, end: time) -> int:
    start_m = start.hour * 60 + start.minute
    end_m = end.hour * 60 + end.minute
    return max(0, end_m - start_m)


def _duration_factor(start: time, end: time) -> float:
    minutes = _duration_minutes(start, end)
    if minutes <= 0:
        return 0.0
    return max(0.5, minutes / 60.0)


def compute_session_costs(
    *,
    session_type: str,
    intensity: str,
    start_time: time,
    end_time: time,
    gym: Gym | None = None,
) -> dict[str, Any]:
    """Energy, injury risk, cooldown, and stub learning-rate for a window."""
    factor = _duration_factor(start_time, end_time)
    base_energy = ENERGY_COST[session_type][intensity]
    energy = int(round(base_energy * factor))
    if session_type == SessionType.DESCANSO:
        energy = 0
    risk = INJURY_RISK_PCT[session_type][intensity]
    cooldown = 0 if session_type == SessionType.DESCANSO else SESSION_COOLDOWN_MINUTES
    return {
        "energy_cost": min(100, energy),
        "injury_risk_pct": risk,
        "cooldown_minutes": cooldown,
        "learning_rate_multiplier": gym_learning_rate_multiplier(gym),
        "duration_minutes": _duration_minutes(start_time, end_time),
    }


def compute_expected_impacts(
    *,
    session_type: str,
    intensity: str,
    start_time: time,
    end_time: time,
    focus_skill: str = "",
    focus_technique_slug: str = "",
    focus_combo_slug: str = "",
    gym: Gym | None = None,
) -> dict[str, Any]:
    """Build the preview deltas that rest-at-21:00 will apply."""
    costs = compute_session_costs(
        session_type=session_type,
        intensity=intensity,
        start_time=start_time,
        end_time=end_time,
        gym=gym,
    )
    rate = float(costs["learning_rate_multiplier"])
    factor = _duration_factor(start_time, end_time)
    base_gain = SKILL_GAIN[session_type][intensity] * factor * rate
    impacts: dict[str, Any] = {
        "energia": -costs["energy_cost"] if session_type != SessionType.DESCANSO else 0,
    }

    if session_type == SessionType.DESCANSO:
        impacts["energia"] = REST_ENERGY_RESTORE[intensity]
        impacts["salud"] = 1 if intensity != Intensity.LOW else 0
        return impacts

    if session_type == SessionType.TECNICA:
        # Prefer trainable derived; pure-formula attrs (equilibrio/…) get no level bump.
        skill = focus_skill if focus_skill in TRAINABLE_DERIVED_FIELDS else ""
        if skill:
            impacts[skill] = round(base_gain, 2)
        if focus_technique_slug and focus_technique_slug in TECHNIQUE_SLUGS:
            impacts["technique_progress"] = {
                "slug": focus_technique_slug,
                "amount": round(base_gain, 2),
            }
        if focus_combo_slug and focus_combo_slug in COMBO_SLUGS:
            impacts["combo_progress"] = {
                "slug": focus_combo_slug,
                "amount": round(base_gain * 0.75, 2),
            }
    elif session_type == SessionType.FISICO:
        skill = focus_skill if focus_skill in PRIMARY_FIELDS else "fuerza"
        impacts[skill] = round(base_gain, 2)
        impacts["vitalidad"] = round(base_gain * 0.25, 2)
    elif session_type == SessionType.SPARRING:
        share = round(base_gain / len(SPARRING_SKILL_SPREAD), 2)
        for skill in SPARRING_SKILL_SPREAD:
            impacts[skill] = share
        impacts["moral"] = round(0.5 * factor, 2)

    return impacts


@transaction.atomic
def ensure_weekly_plan(boxer: Boxer, week_start: date) -> WeeklyPlan:
    week_start = week_start_for(week_start)
    plan, _ = WeeklyPlan.objects.get_or_create(
        boxer=boxer,
        week_start=week_start,
    )
    # Ensure seven daily shells for the UI calendar.
    for offset in range(7):
        day = week_start + timedelta(days=offset)
        DailyPlan.objects.get_or_create(weekly_plan=plan, date=day)
    return plan


def ensure_daily_plan(boxer: Boxer, day: date) -> DailyPlan:
    weekly = ensure_weekly_plan(boxer, week_start_for(day))
    daily, _ = DailyPlan.objects.get_or_create(weekly_plan=weekly, date=day)
    return daily


def _sessions_qs_for_week(boxer: Boxer, week_start: date):
    return TrainingSession.objects.filter(
        daily_plan__weekly_plan__boxer=boxer,
        daily_plan__weekly_plan__week_start=week_start,
    ).select_related("daily_plan")


def count_sparring_in_week(
    boxer: Boxer,
    week_start: date,
    *,
    exclude_session_id: int | None = None,
) -> int:
    qs = _sessions_qs_for_week(boxer, week_start).filter(
        session_type=SessionType.SPARRING,
    ).exclude(status=SessionStatus.SKIPPED)
    if exclude_session_id:
        qs = qs.exclude(pk=exclude_session_id)
    return qs.count()


def _time_to_minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def validate_cooldown(
    daily: DailyPlan,
    *,
    start_time: time,
    end_time: time,
    session_type: str,
    exclude_session_id: int | None = None,
) -> None:
    """Enforce cooldown gap between non-descanso sessions on the same day."""
    if session_type == SessionType.DESCANSO:
        return
    siblings = daily.sessions.exclude(status=SessionStatus.SKIPPED)
    if exclude_session_id:
        siblings = siblings.exclude(pk=exclude_session_id)
    new_start = _time_to_minutes(start_time)
    new_end = _time_to_minutes(end_time)
    for other in siblings:
        other_start = _time_to_minutes(other.start_time)
        other_end = _time_to_minutes(other.end_time)
        # Overlap
        if new_start < other_end and new_end > other_start:
            raise ValidationError(
                {
                    "start_time": (
                        f"Se solapa con {other.get_session_type_display()} "
                        f"({other.start_time}-{other.end_time})."
                    )
                }
            )
        if other.session_type == SessionType.DESCANSO:
            continue
        # Cooldown after the earlier session.
        if other_end <= new_start:
            gap = new_start - other_end
            needed = other.cooldown_minutes or SESSION_COOLDOWN_MINUTES
            if gap < needed:
                raise ValidationError(
                    {
                        "start_time": (
                            f"Cooldown de {needed} min tras "
                            f"{other.get_session_type_display()} "
                            f"(faltan {needed - gap} min)."
                        )
                    }
                )
        if new_end <= other_start:
            gap = other_start - new_end
            needed = SESSION_COOLDOWN_MINUTES
            if session_type != SessionType.DESCANSO and gap < needed:
                raise ValidationError(
                    {
                        "end_time": (
                            f"Cooldown de {needed} min antes de "
                            f"{other.get_session_type_display()}."
                        )
                    }
                )


def validate_boxer_can_train(boxer: Boxer, session_type: str) -> None:
    if not boxer.activo:
        raise ValidationError("El boxer no está activo en la plantilla.")
    if boxer.estado == ActivityState.INJURED and session_type != SessionType.DESCANSO:
        raise ValidationError(
            "El boxer está lesionado: solo se puede planificar descanso."
        )


def validate_session_rules(
    *,
    boxer: Boxer,
    daily: DailyPlan,
    session_type: str,
    intensity: str,
    start_time: time,
    end_time: time,
    focus_skill: str = "",
    focus_technique_slug: str = "",
    focus_combo_slug: str = "",
    exclude_session_id: int | None = None,
) -> None:
    if end_time <= start_time:
        raise ValidationError({"end_time": "La hora fin debe ser posterior al inicio."})
    if _duration_minutes(start_time, end_time) < MIN_SESSION_MINUTES:
        raise ValidationError(
            {
                "end_time": (
                    f"La sesión debe durar al menos {MIN_SESSION_MINUTES} minutos."
                )
            }
        )
    validate_boxer_can_train(boxer, session_type)
    if daily.is_resolved:
        raise ValidationError("Este día ya fue resuelto a las 21:00; no se puede editar.")

    if session_type == SessionType.SPARRING:
        week_start = daily.weekly_plan.week_start
        count = count_sparring_in_week(
            boxer, week_start, exclude_session_id=exclude_session_id
        )
        if count >= WEEKLY_SPARRING_LIMIT:
            raise ValidationError(
                {
                    "session_type": (
                        f"Sparring limitado a {WEEKLY_SPARRING_LIMIT} por semana."
                    )
                }
            )

    if focus_skill and focus_skill not in FOCUSABLE_SKILLS:
        raise ValidationError({"focus_skill": f"Foco «{focus_skill}» no reconocido."})
    if focus_technique_slug and focus_technique_slug not in TECHNIQUE_SLUGS:
        raise ValidationError(
            {"focus_technique_slug": f"Técnica «{focus_technique_slug}» desconocida."}
        )
    if focus_combo_slug and focus_combo_slug not in COMBO_SLUGS:
        raise ValidationError(
            {"focus_combo_slug": f"Combo «{focus_combo_slug}» desconocido."}
        )

    if session_type == SessionType.TECNICA and not (
        focus_skill or focus_technique_slug or focus_combo_slug
    ):
        raise ValidationError(
            {"focus_skill": "Elige skill, técnica o combo para entrenamiento técnico."}
        )
    if (
        session_type == SessionType.TECNICA
        and focus_skill
        and focus_skill in DERIVED_FIELDS
        and focus_skill not in TRAINABLE_DERIVED_FIELDS
    ):
        raise ValidationError(
            {
                "focus_skill": (
                    "Técnica solo entrena daño / velocidad / resistencia / defensa "
                    "(equilibrio sale de la fórmula)."
                )
            }
        )
    if session_type == SessionType.FISICO:
        if focus_skill and focus_skill not in PHYSICAL_FIELDS:
            raise ValidationError(
                {"focus_skill": "Físico solo admite atributos físicos."}
            )
        if not focus_skill:
            raise ValidationError({"focus_skill": "Elige un atributo físico."})

    validate_cooldown(
        daily,
        start_time=start_time,
        end_time=end_time,
        session_type=session_type,
        exclude_session_id=exclude_session_id,
    )


def collect_overtraining_alerts(
    boxer: Boxer,
    week_start: date,
) -> list[OvertrainingAlert]:
    """Surface overtraining risk for the weekly planner UI."""
    alerts: list[OvertrainingAlert] = []
    week_start = week_start_for(week_start)
    days = DailyPlan.objects.filter(
        weekly_plan__boxer=boxer,
        weekly_plan__week_start=week_start,
    ).prefetch_related("sessions")

    projected_energy = boxer.energia
    high_streak = 0

    for daily in days:
        sessions = [
            s
            for s in daily.sessions.all()
            if s.status == SessionStatus.PLANNED
            or (s.status == SessionStatus.APPLIED and daily.date == timezone.localdate())
        ]
        # Prefer planned-only for forward-looking alerts.
        planned = [s for s in daily.sessions.all() if s.status != SessionStatus.SKIPPED]
        day_energy = sum(
            s.energy_cost for s in planned if s.session_type != SessionType.DESCANSO
        )
        day_restore = sum(
            int(s.expected_impacts.get("energia", 0))
            for s in planned
            if s.session_type == SessionType.DESCANSO
        )
        flagged = False
        if day_energy >= OVERTRAINING_DAILY_ENERGY:
            alerts.append(
                OvertrainingAlert(
                    level="danger",
                    message=(
                        f"{daily.date}: gasto energético diario alto "
                        f"({day_energy} ≥ {OVERTRAINING_DAILY_ENERGY})."
                    ),
                    day=daily.date,
                )
            )
            flagged = True

        for s in planned:
            if s.session_type == SessionType.DESCANSO:
                high_streak = 0
            elif s.intensity == Intensity.HIGH:
                high_streak += 1
                if high_streak >= HIGH_INTENSITY_WITHOUT_REST_ALERT:
                    alerts.append(
                        OvertrainingAlert(
                            level="warning",
                            message=(
                                f"{daily.date}: {high_streak} sesiones de alta "
                                "intensidad seguidas sin descanso."
                            ),
                            day=daily.date,
                        )
                    )
                    flagged = True
            else:
                high_streak = 0

        projected_energy = max(
            0, min(100, projected_energy - day_energy + day_restore)
        )
        if projected_energy < MIN_ENERGY_RESERVE and day_energy > 0:
            alerts.append(
                OvertrainingAlert(
                    level="danger",
                    message=(
                        f"{daily.date}: la energía proyectada cae a "
                        f"{projected_energy} (reserva mínima {MIN_ENERGY_RESERVE})."
                    ),
                    day=daily.date,
                )
            )
            flagged = True

        if daily.overtraining_flag != flagged:
            DailyPlan.objects.filter(pk=daily.pk).update(overtraining_flag=flagged)

    if boxer.estado == ActivityState.INJURED:
        alerts.insert(
            0,
            OvertrainingAlert(
                level="danger",
                message="Boxer lesionado: limita el plan a descanso hasta recuperarse.",
            ),
        )
    return alerts


def refresh_boxer_activity_state(boxer: Boxer, *, today: date | None = None) -> Boxer:
    """Align activity state with injury / planned training for today."""
    if boxer.estado == ActivityState.INJURED:
        return boxer
    today = today or timezone.localdate()
    has_training = TrainingSession.objects.filter(
        daily_plan__weekly_plan__boxer=boxer,
        daily_plan__date=today,
        status=SessionStatus.PLANNED,
    ).exclude(session_type=SessionType.DESCANSO).exists()
    new_state = ActivityState.TRAINING if has_training else ActivityState.RESTING
    if boxer.estado != new_state:
        Boxer.objects.filter(pk=boxer.pk).update(estado=new_state)
        boxer.estado = new_state
    return boxer


@transaction.atomic
def add_session(
    *,
    boxer: Boxer,
    day: date,
    session_type: str,
    start_time: time,
    end_time: time,
    intensity: str = Intensity.MEDIUM,
    focus_skill: str = "",
    focus_technique_slug: str = "",
    focus_combo_slug: str = "",
) -> TrainingSession:
    daily = ensure_daily_plan(boxer, day)
    validate_session_rules(
        boxer=boxer,
        daily=daily,
        session_type=session_type,
        intensity=intensity,
        start_time=start_time,
        end_time=end_time,
        focus_skill=focus_skill,
        focus_technique_slug=focus_technique_slug,
        focus_combo_slug=focus_combo_slug,
    )
    gym = boxer.gym
    costs = compute_session_costs(
        session_type=session_type,
        intensity=intensity,
        start_time=start_time,
        end_time=end_time,
        gym=gym,
    )
    impacts = compute_expected_impacts(
        session_type=session_type,
        intensity=intensity,
        start_time=start_time,
        end_time=end_time,
        focus_skill=focus_skill,
        focus_technique_slug=focus_technique_slug,
        focus_combo_slug=focus_combo_slug,
        gym=gym,
    )
    part_index = daily.sessions.count()
    session = TrainingSession(
        daily_plan=daily,
        session_type=session_type,
        start_time=start_time,
        end_time=end_time,
        intensity=intensity,
        focus_skill=focus_skill,
        focus_technique_slug=focus_technique_slug,
        focus_combo_slug=focus_combo_slug,
        part_index=part_index,
        energy_cost=costs["energy_cost"],
        injury_risk_pct=costs["injury_risk_pct"],
        learning_rate_multiplier=costs["learning_rate_multiplier"],
        expected_impacts=impacts,
        cooldown_minutes=costs["cooldown_minutes"],
        status=SessionStatus.PLANNED,
    )
    session.full_clean()
    session.save()
    collect_overtraining_alerts(boxer, daily.weekly_plan.week_start)
    refresh_boxer_activity_state(boxer, today=day)
    return session


@transaction.atomic
def remove_session(session: TrainingSession) -> None:
    if session.daily_plan.is_resolved or session.status == SessionStatus.APPLIED:
        raise ValidationError("No se puede borrar una sesión ya aplicada.")
    boxer = session.boxer
    week_start = session.daily_plan.weekly_plan.week_start
    day = session.daily_plan.date
    session.delete()
    collect_overtraining_alerts(boxer, week_start)
    refresh_boxer_activity_state(boxer, today=day)


def _clamp_stat(value: float, *, lo: int = 0, hi: int = 100) -> int:
    return max(lo, min(hi, int(round(value))))


def _apply_impacts_to_boxer(boxer: Boxer, impacts: dict[str, Any]) -> list[str]:
    """
    Apply session impacts.

    Trainable derived attrs raise ``nivel_entrenamiento_*`` (capped by primaries);
    primaries and status mutate directly. Derived combat values are refreshed via
    ``Boxer.calcular_atributos_derivados`` on the subsequent ``boxer.save()``.
    """
    notes: list[str] = []
    derived_dirty = False
    for key, raw in impacts.items():
        if key in ("technique_progress", "combo_progress"):
            continue
        if key in TRAINABLE_DERIVED_FIELDS:
            before_lvl, after_lvl = boxer.raise_training_level(key, raw)
            if after_lvl != before_lvl:
                field = TRAINING_LEVEL_FIELDS[key]
                notes.append(f"{field}: {before_lvl}→{after_lvl}")
                derived_dirty = True
        elif key in PRIMARY_FIELDS:
            before = getattr(boxer, key)
            after = _clamp_stat(before + float(raw), lo=STAT_MIN, hi=100)
            setattr(boxer, key, after)
            if after != before:
                notes.append(f"{key}: {before}→{after}")
                derived_dirty = True
        elif key in STATUS_FIELDS:
            before = getattr(boxer, key)
            after = _clamp_stat(before + float(raw), lo=0, hi=100)
            setattr(boxer, key, after)
            if after != before:
                notes.append(f"{key}: {before}→{after}")
        elif key in ALL_STAT_FIELDS:
            # Pure-formula derived (equilibrio for now): ignore direct bumps —
            # they come from calcular_atributos_derivados.
            continue

    tech = impacts.get("technique_progress") or {}
    slug = tech.get("slug")
    if slug and slug in TECHNIQUE_SLUGS:
        hab = dict(boxer.habilidades_especiales or {})
        kind = next(
            (t["kind"] for t in TECHNIQUE_CATALOG if t["slug"] == slug),
            "punch",
        )
        bucket = "defensas" if kind in ("evasion", "defense") else "tecnicas"
        learned = list(hab.get(bucket) or [])
        known = {habilidad_entry_slug(e) for e in learned}
        if slug not in known and float(tech.get("amount", 0)) >= 1.0:
            learned.append(seed_habilidad_entry(slug, kind_bucket=bucket))
            hab[bucket] = learned
            boxer.habilidades_especiales = hab
            notes.append(f"habilidad aprendida: {slug}")

    combo = impacts.get("combo_progress") or {}
    cslug = combo.get("slug")
    if cslug and cslug in COMBO_SLUGS:
        hab = dict(boxer.habilidades_especiales or {})
        learned_c = list(hab.get("combos") or [])
        known_c = {habilidad_entry_slug(e) for e in learned_c}
        if cslug not in known_c and float(combo.get("amount", 0)) >= 1.0:
            learned_c.append(seed_habilidad_entry(cslug, kind_bucket="combos"))
            hab["combos"] = learned_c
            boxer.habilidades_especiales = hab
            notes.append(f"combo aprendido: {cslug}")

    if derived_dirty:
        before_derived = {f: getattr(boxer, f) for f in DERIVED_FIELDS}
        after_derived = boxer.calcular_atributos_derivados()
        for field, after in after_derived.items():
            if after != before_derived.get(field):
                notes.append(f"{field}: {before_derived[field]}→{after}")
    return notes


def _roll_injury(session: TrainingSession) -> bool:
    risk = float(session.injury_risk_pct)
    if risk <= 0:
        return False
    return random.random() * 100 < risk


@transaction.atomic
def resolve_daily_plan(
    daily: DailyPlan,
    *,
    now: datetime | None = None,
    force: bool = False,
) -> ResolveResult:
    """Apply expected impacts for one day (rest-at-21:00)."""
    result = ResolveResult()
    if daily.is_resolved and not force:
        result.skipped += 1
        result.details.append(f"{daily.date}: ya resuelto")
        return result

    boxer = Boxer.objects.select_for_update().select_related("gym").get(
        pk=daily.weekly_plan.boxer_id
    )
    aware_now = now or timezone.now()
    sessions = list(
        daily.sessions.filter(status=SessionStatus.PLANNED).order_by(
            "start_time", "part_index", "id"
        )
    )
    if boxer.estado == ActivityState.INJURED:
        # Only apply descanso while injured; skip load sessions.
        for session in sessions:
            if session.session_type != SessionType.DESCANSO:
                session.status = SessionStatus.SKIPPED
                session.applied_at = aware_now
                session.save(update_fields=["status", "applied_at"])
                result.skipped += 1
                continue
            notes = _apply_impacts_to_boxer(boxer, session.expected_impacts or {})
            session.status = SessionStatus.APPLIED
            session.applied_at = aware_now
            session.save(update_fields=["status", "applied_at"])
            result.sessions_applied += 1
            result.details.extend(notes)
    else:
        injured = False
        for session in sessions:
            if injured and session.session_type != SessionType.DESCANSO:
                session.status = SessionStatus.SKIPPED
                session.applied_at = aware_now
                session.save(update_fields=["status", "applied_at"])
                result.skipped += 1
                continue
            notes = _apply_impacts_to_boxer(boxer, session.expected_impacts or {})
            if session.session_type != SessionType.DESCANSO and _roll_injury(session):
                injured = True
                boxer.estado = ActivityState.INJURED
                boxer.salud = _clamp_stat(boxer.salud - 15)
                result.injuries += 1
                notes.append("lesión")
            session.status = SessionStatus.APPLIED
            session.applied_at = aware_now
            session.save(update_fields=["status", "applied_at"])
            result.sessions_applied += 1
            result.details.extend(notes)
            if session.session_type != SessionType.DESCANSO:
                boxer.entrenamiento_sesiones += 1
                boxer.entrenamiento_progreso = _clamp_stat(
                    boxer.entrenamiento_progreso + 3
                )
                boxer.ultimo_entrenamiento = aware_now

    if boxer.estado != ActivityState.INJURED:
        boxer.estado = ActivityState.RESTING
    boxer.save()
    daily.resolved_at = aware_now
    daily.save(update_fields=["resolved_at"])
    result.daily_plans = 1
    return result


def resolve_rest_at_21(
    *,
    now: datetime | None = None,
    manager_id: int | None = None,
    boxer_id: int | None = None,
    force: bool = False,
) -> ResolveResult:
    """
    Resolve daily plans whose local manager clock is at/after 21:00.

    Assumption: each manager's ``User.timezone`` (default Europe/Madrid) is the
    official clock. When local time ≥ 21:00, that local calendar day's planned
    sessions are applied. Callable from management command or tests.
    """
    from django.contrib.auth import get_user_model

    User = get_user_model()
    aware_now = now or timezone.now()
    result = ResolveResult()

    users = User.objects.all()
    if manager_id:
        users = users.filter(pk=manager_id)
    if boxer_id:
        users = users.filter(gyms__boxers__pk=boxer_id).distinct()

    for user in users.iterator():
        local = local_now_for_user(user, now=aware_now)
        if not force and local.hour < REST_RESOLUTION_HOUR:
            continue
        local_day = local.date()
        day_qs = DailyPlan.objects.filter(
            weekly_plan__boxer__gym__manager=user,
            date=local_day,
            resolved_at__isnull=True,
        ).filter(
            Q(sessions__status=SessionStatus.PLANNED) | Q(sessions__isnull=False)
        )
        if boxer_id:
            day_qs = day_qs.filter(weekly_plan__boxer_id=boxer_id)
        day_qs = day_qs.distinct().select_related("weekly_plan")
        for daily in day_qs:
            if not daily.sessions.filter(status=SessionStatus.PLANNED).exists():
                # Mark empty days resolved so we don't revisit forever.
                if force or local.hour >= REST_RESOLUTION_HOUR:
                    DailyPlan.objects.filter(pk=daily.pk, resolved_at__isnull=True).update(
                        resolved_at=aware_now
                    )
                continue
            partial = resolve_daily_plan(daily, now=aware_now, force=force)
            result.daily_plans += partial.daily_plans
            result.sessions_applied += partial.sessions_applied
            result.injuries += partial.injuries
            result.skipped += partial.skipped
            result.details.extend(partial.details)
    return result


def default_window_for_day(daily: DailyPlan) -> tuple[time, time]:
    """Suggest the next free from–to window (2h blocks starting 09:00)."""
    occupied = list(
        daily.sessions.exclude(status=SessionStatus.SKIPPED).order_by("start_time")
    )
    cursor = time(9, 0)
    span = timedelta(hours=2)
    for _ in range(6):
        end_dt = datetime.combine(date.today(), cursor) + span
        end = end_dt.time()
        clash = False
        for other in occupied:
            if cursor < other.end_time and end > other.start_time:
                clash = True
                # Jump past other + cooldown
                after = datetime.combine(date.today(), other.end_time) + timedelta(
                    minutes=SESSION_COOLDOWN_MINUTES
                )
                cursor = after.time()
                break
        if not clash:
            return cursor, end
    return time(16, 0), time(18, 0)
