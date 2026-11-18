"""Tests for training caps, cooldowns, sparring limit, and rest-at-21:00."""

from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from allauth.account.models import EmailAddress

from boxers.models import ActivityState
from boxers.services import create_boxer
from gyms.services import create_starter_gym

from .models import Intensity, SessionStatus, SessionType, TrainingSession
from .services import (
    DEFAULT_MANAGER_TIMEZONE,
    SESSION_COOLDOWN_MINUTES,
    WEEKLY_SPARRING_LIMIT,
    add_session,
    collect_overtraining_alerts,
    compute_expected_impacts,
    ensure_weekly_plan,
    gym_learning_rate_multiplier,
    resolve_daily_plan,
    resolve_rest_at_21,
    week_start_for,
)

User = get_user_model()


def _manager(**kwargs):
    defaults = {
        "username": "coach",
        "email": "coach@example.com",
        "password": "Str0ng-Pass-Word!",
        "display_name": "Coach",
        "terms_accepted": True,
        "timezone": "Europe/Madrid",
    }
    defaults.update(kwargs)
    password = defaults.pop("password")
    user = User.objects.create_user(password=password, **defaults)
    EmailAddress.objects.create(
        user=user, email=user.email, primary=True, verified=True
    )
    return user


def _valid_bonuses():
    # 40-point pool: 10+10+5+5+5+5
    return {
        "jab": 10,
        "cross": 10,
        "hook": 5,
        "uppercut": 5,
        "defensa": 5,
        "movimiento": 5,
    }


class TrainingMechanicsTests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.gym = create_starter_gym(
            manager=self.user, nombre="Ring Sur", ubicacion="Sevilla"
        )
        self.boxer = create_boxer(
            gym=self.gym,
            nombre="Paco",
            skill_bonuses=_valid_bonuses(),
        )
        self.monday = week_start_for(date(2026, 11, 16))  # Monday

    def test_week_start_is_monday(self):
        self.assertEqual(self.monday.weekday(), 0)
        self.assertEqual(week_start_for(date(2026, 11, 18)), self.monday)

    def test_learning_rate_is_stub_multiplier(self):
        rate = gym_learning_rate_multiplier(self.gym)
        self.assertEqual(rate, Decimal("1.00"))

    def test_add_tecnica_session_stores_impacts(self):
        session = add_session(
            boxer=self.boxer,
            day=self.monday,
            session_type=SessionType.TECNICA,
            start_time=time(9, 0),
            end_time=time(11, 0),
            intensity=Intensity.MEDIUM,
            focus_skill="jab",
        )
        self.assertEqual(session.status, SessionStatus.PLANNED)
        self.assertGreater(session.energy_cost, 0)
        self.assertIn("jab", session.expected_impacts)
        self.assertEqual(session.learning_rate_multiplier, Decimal("1.00"))
        self.boxer.refresh_from_db()
        self.assertEqual(self.boxer.estado, ActivityState.TRAINING)

    def test_sparring_weekly_limit(self):
        add_session(
            boxer=self.boxer,
            day=self.monday,
            session_type=SessionType.SPARRING,
            start_time=time(10, 0),
            end_time=time(12, 0),
            intensity=Intensity.LOW,
        )
        with self.assertRaises(ValidationError) as ctx:
            add_session(
                boxer=self.boxer,
                day=self.monday + timedelta(days=2),
                session_type=SessionType.SPARRING,
                start_time=time(10, 0),
                end_time=time(12, 0),
                intensity=Intensity.LOW,
            )
        self.assertIn("Sparring", str(ctx.exception))
        self.assertEqual(WEEKLY_SPARRING_LIMIT, 1)

    def test_cooldown_between_sessions(self):
        add_session(
            boxer=self.boxer,
            day=self.monday,
            session_type=SessionType.FISICO,
            start_time=time(9, 0),
            end_time=time(10, 0),
            intensity=Intensity.MEDIUM,
            focus_skill="fuerza",
        )
        # Starts only 30 min after previous end — below cooldown.
        with self.assertRaises(ValidationError) as ctx:
            add_session(
                boxer=self.boxer,
                day=self.monday,
                session_type=SessionType.TECNICA,
                start_time=time(10, 30),
                end_time=time(11, 30),
                intensity=Intensity.LOW,
                focus_skill="cross",
            )
        self.assertIn("Cooldown", str(ctx.exception))
        self.assertEqual(SESSION_COOLDOWN_MINUTES, 60)

        # After full cooldown — OK.
        session = add_session(
            boxer=self.boxer,
            day=self.monday,
            session_type=SessionType.TECNICA,
            start_time=time(11, 0),
            end_time=time(12, 0),
            intensity=Intensity.LOW,
            focus_skill="cross",
        )
        self.assertEqual(session.focus_skill, "cross")

    def test_injured_boxer_only_descanso(self):
        self.boxer.estado = ActivityState.INJURED
        self.boxer.save()
        with self.assertRaises(ValidationError):
            add_session(
                boxer=self.boxer,
                day=self.monday,
                session_type=SessionType.FISICO,
                start_time=time(9, 0),
                end_time=time(10, 0),
                focus_skill="fuerza",
            )
        rest = add_session(
            boxer=self.boxer,
            day=self.monday,
            session_type=SessionType.DESCANSO,
            start_time=time(9, 0),
            end_time=time(10, 0),
            intensity=Intensity.MEDIUM,
        )
        self.assertEqual(rest.energy_cost, 0)
        self.assertGreater(rest.expected_impacts.get("energia", 0), 0)

    def test_overtraining_alerts_for_heavy_day(self):
        # Stack high-cost sessions across the day with proper cooldowns.
        windows = [
            (time(8, 0), time(10, 0)),
            (time(11, 0), time(13, 0)),
            (time(14, 0), time(16, 0)),
            (time(17, 0), time(19, 0)),
        ]
        for start, end in windows:
            add_session(
                boxer=self.boxer,
                day=self.monday,
                session_type=SessionType.FISICO,
                start_time=start,
                end_time=end,
                intensity=Intensity.HIGH,
                focus_skill="fuerza",
            )
        alerts = collect_overtraining_alerts(self.boxer, self.monday)
        self.assertTrue(any(a.level == "danger" for a in alerts))

    def test_resolve_daily_applies_skill_impact(self):
        before = self.boxer.jab
        session = add_session(
            boxer=self.boxer,
            day=self.monday,
            session_type=SessionType.TECNICA,
            start_time=time(9, 0),
            end_time=time(11, 0),
            intensity=Intensity.HIGH,
            focus_skill="jab",
        )
        daily = session.daily_plan
        # Avoid flaky injury: zero risk for this assertion.
        TrainingSession.objects.filter(pk=session.pk).update(injury_risk_pct=0)
        session.refresh_from_db()

        result = resolve_daily_plan(daily, now=timezone.now())
        self.assertEqual(result.daily_plans, 1)
        self.assertEqual(result.sessions_applied, 1)
        self.boxer.refresh_from_db()
        self.assertGreaterEqual(self.boxer.jab, before)
        self.assertEqual(self.boxer.estado, ActivityState.RESTING)
        daily.refresh_from_db()
        self.assertIsNotNone(daily.resolved_at)
        session.refresh_from_db()
        self.assertEqual(session.status, SessionStatus.APPLIED)
        self.assertLess(self.boxer.energia, 100)

    def test_resolve_rest_at_21_respects_timezone(self):
        add_session(
            boxer=self.boxer,
            day=date(2026, 11, 18),
            session_type=SessionType.TECNICA,
            start_time=time(9, 0),
            end_time=time(10, 30),
            intensity=Intensity.MEDIUM,
            focus_skill="hook",
        )
        TrainingSession.objects.update(injury_risk_pct=0)

        # 20:30 Madrid — should NOT resolve yet.
        early = datetime(2026, 11, 18, 20, 30, tzinfo=ZoneInfo("Europe/Madrid"))
        result_early = resolve_rest_at_21(now=early.astimezone(ZoneInfo("UTC")))
        self.assertEqual(result_early.daily_plans, 0)

        # 21:05 Madrid — resolves.
        late = datetime(2026, 11, 18, 21, 5, tzinfo=ZoneInfo("Europe/Madrid"))
        result_late = resolve_rest_at_21(now=late.astimezone(ZoneInfo("UTC")))
        self.assertEqual(result_late.daily_plans, 1)
        self.assertGreaterEqual(result_late.sessions_applied, 1)

    def test_default_timezone_assumption(self):
        user = _manager(
            username="notz",
            email="notz@example.com",
            timezone="",
        )
        self.assertEqual(user.timezone, "")
        # Blank falls back in services.
        from .services import manager_timezone_name

        self.assertEqual(manager_timezone_name(user), DEFAULT_MANAGER_TIMEZONE)

    def test_expected_impacts_tecnica_vs_fisico(self):
        tech = compute_expected_impacts(
            session_type=SessionType.TECNICA,
            intensity=Intensity.MEDIUM,
            start_time=time(9, 0),
            end_time=time(11, 0),
            focus_skill="jab",
            focus_technique_slug="slip",
            gym=self.gym,
        )
        self.assertIn("jab", tech)
        self.assertIn("technique_progress", tech)
        phys = compute_expected_impacts(
            session_type=SessionType.FISICO,
            intensity=Intensity.MEDIUM,
            start_time=time(9, 0),
            end_time=time(11, 0),
            focus_skill="velocidad",
            gym=self.gym,
        )
        self.assertIn("velocidad", phys)


class TrainingUITests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.gym = create_starter_gym(
            manager=self.user, nombre="Club UI", ubicacion="Valencia"
        )
        self.boxer = create_boxer(
            gym=self.gym,
            nombre="Lola",
            skill_bonuses=_valid_bonuses(),
        )
        self.client.force_login(self.user)

    def test_weekly_planner_renders(self):
        url = reverse("training:weekly", kwargs={"boxer_id": self.boxer.pk})
        resp = self.client.get(url)
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, "Plan semanal")
        self.assertContains(resp, "Técnica")
        self.assertContains(resp, "Sparring")

    def test_drop_session_via_post(self):
        monday = week_start_for(timezone.localdate())
        ensure_weekly_plan(self.boxer, monday)
        url = reverse("training:session_drop", kwargs={"boxer_id": self.boxer.pk})
        resp = self.client.post(
            url,
            {
                "session_type": SessionType.TECNICA,
                "day": monday.isoformat(),
                "intensity": Intensity.MEDIUM,
            },
            HTTP_X_REQUESTED_WITH="XMLHttpRequest",
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertTrue(data["ok"])
        self.assertEqual(
            TrainingSession.objects.filter(
                daily_plan__weekly_plan__boxer=self.boxer
            ).count(),
            1,
        )

    def test_gym_hub_lists_boxers(self):
        url = reverse("training:gym_hub", kwargs={"gym_id": self.gym.pk})
        resp = self.client.get(url)
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, self.boxer.nombre)

    def test_boxer_profile_links_to_planner(self):
        url = reverse("boxers:detail", kwargs={"pk": self.boxer.pk})
        resp = self.client.get(url)
        self.assertContains(resp, reverse("training:weekly", args=[self.boxer.pk]))
