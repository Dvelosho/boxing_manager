"""Auth and dashboard smoke tests (SQLite)."""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from django.urls import reverse

from allauth.account.models import EmailAddress

from boxers.models import Boxer
from boxers.services import create_boxer
from gyms.models import Gym
from gyms.services import create_starter_gym
from matches.models import Match, MatchType

User = get_user_model()


def _manager(**kwargs):
    defaults = {
        "username": "mgr",
        "email": "mgr@example.com",
        "password": "Str0ng-Pass-Word!",
        "display_name": "Mgr",
        "terms_accepted": True,
    }
    defaults.update(kwargs)
    password = defaults.pop("password")
    user = User.objects.create_user(password=password, **defaults)
    EmailAddress.objects.create(
        user=user, email=user.email, primary=True, verified=True
    )
    return user


def _bonuses():
    return {"fuerza": 10, "agilidad": 10, "vitalidad": 10}


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    ACCOUNT_EMAIL_VERIFICATION="mandatory",
)
class ManagerRegistrationTests(TestCase):
    def test_signup_requires_terms_and_sends_confirmation(self):
        url = reverse("account_signup")
        response = self.client.post(
            url,
            {
                "email": "manager@example.com",
                "display_name": "Ana Manager",
                "country": "España",
                "password1": "Str0ng-Pass-Word!",
                "password2": "Str0ng-Pass-Word!",
                # terms_accepted omitted
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(email="manager@example.com").exists())

        response = self.client.post(
            url,
            {
                "email": "manager@example.com",
                "display_name": "Ana Manager",
                "country": "España",
                "password1": "Str0ng-Pass-Word!",
                "password2": "Str0ng-Pass-Word!",
                "terms_accepted": "on",
            },
        )
        self.assertEqual(response.status_code, 302)
        user = User.objects.get(email="manager@example.com")
        self.assertEqual(user.display_name, "Ana Manager")
        self.assertEqual(user.country, "España")
        self.assertTrue(user.terms_accepted)
        self.assertIsNotNone(user.terms_accepted_at)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("confirm", mail.outbox[0].body.lower())

    def test_login_and_dashboard(self):
        user = User.objects.create_user(
            username="manager1",
            email="login@example.com",
            password="Str0ng-Pass-Word!",
            display_name="Login Manager",
            country="México",
            terms_accepted=True,
        )
        EmailAddress.objects.create(
            user=user,
            email=user.email,
            primary=True,
            verified=True,
        )
        gym = Gym.objects.create(
            manager=user,
            nombre="Gimnasio Norte",
            ubicacion="CDMX",
            nivel=2,
            recursos=40,
        )
        Boxer.objects.create(gym=gym, nombre="Río Díaz", activo=True)
        Boxer.objects.create(gym=gym, nombre="Inactivo", activo=False)

        login = self.client.post(
            reverse("account_login"),
            {
                "login": "login@example.com",
                "password": "Str0ng-Pass-Word!",
            },
        )
        self.assertEqual(login.status_code, 302)

        dash = self.client.get(reverse("accounts:dashboard"))
        self.assertEqual(dash.status_code, 200)
        self.assertContains(dash, "Gimnasio Norte")
        self.assertContains(dash, "Río Díaz")
        self.assertNotContains(dash, "Inactivo")
        self.assertContains(dash, "40")
        self.assertContains(dash, "No hay combates programados")
        self.assertContains(dash, 'id="react-dashboard-root"')

    def test_dashboard_requires_login(self):
        response = self.client.get(reverse("accounts:dashboard"))
        self.assertEqual(response.status_code, 302)
        self.assertIn("/accounts/login/", response.url)


class DashboardApiTests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.gym = create_starter_gym(
            manager=self.user, nombre="API Gym", ubicacion="Valparaíso"
        )
        self.boxer_a = create_boxer(
            gym=self.gym, nombre="Alpha", skill_bonuses=_bonuses()
        )
        other = _manager(username="rival", email="rival@example.com")
        other_gym = create_starter_gym(
            manager=other, nombre="Rival Gym", ubicacion="Santiago"
        )
        self.boxer_b = create_boxer(
            gym=other_gym, nombre="Beta", skill_bonuses=_bonuses()
        )
        self.monday = date(2026, 11, 16)  # Monday
        Match.objects.create(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.monday + timedelta(days=2),
            match_type=MatchType.AMISTOSO,
            rounds_scheduled=4,
        )

    def test_api_requires_auth(self):
        response = self.client.get(reverse("accounts:api_dashboard"))
        self.assertEqual(response.status_code, 401)

    def test_api_returns_gym_and_week_events(self):
        self.client.login(email="mgr@example.com", password="Str0ng-Pass-Word!")
        response = self.client.get(
            reverse("accounts:api_dashboard"),
            {"week_start": self.monday.isoformat()},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["week_start"], self.monday.isoformat())
        self.assertEqual(payload["gym"]["nombre"], "API Gym")
        self.assertEqual(len(payload["events"]), 1)
        event = payload["events"][0]
        self.assertEqual(event["opponent"]["nombre"], "Beta")
        self.assertEqual(event["own_boxer"]["nombre"], "Alpha")
        self.assertEqual(event["time"], "20:00")
        self.assertIn("precombat_url", event)
        self.assertTrue(event["needs_setup"])
        self.assertFalse(event["config_locked"])
        fight_day = next(d for d in payload["days"] if d["has_fight"])
        self.assertEqual(fight_day["date"], (self.monday + timedelta(days=2)).isoformat())
        self.assertTrue(fight_day["has_fight"])

    def test_logout_requires_post(self):
        user = User.objects.create_user(
            username="out",
            email="out@example.com",
            password="Str0ng-Pass-Word!",
        )
        EmailAddress.objects.create(
            user=user, email=user.email, primary=True, verified=True
        )
        self.client.login(email="out@example.com", password="Str0ng-Pass-Word!")
        # GET should not silently log out when ACCOUNT_LOGOUT_ON_GET is False
        get_response = self.client.get(reverse("account_logout"))
        self.assertEqual(get_response.status_code, 200)
        self.assertTrue(get_response.wsgi_request.user.is_authenticated)

        post_response = self.client.post(reverse("account_logout"))
        self.assertEqual(post_response.status_code, 302)
