"""Boxer model validation, capacity, creation pool, and profile tests."""

import io

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image

from allauth.account.models import EmailAddress

from gyms.models import STARTER_CAPACITY
from gyms.services import create_starter_gym

from .forms import DEFAULT_SKILL_BONUSES, BoxerCreateForm
from .models import (
    CORE_SKILL_FIELDS,
    CREATION_SKILL_BASE,
    CREATION_SKILL_POOL,
    ActivityState,
    Boxer,
    WeightCategory,
)
from .services import create_boxer, validate_skill_allocation

User = get_user_model()


def _tiny_png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (1, 1), color=(40, 40, 200)).save(buf, format="PNG")
    return buf.getvalue()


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


def _valid_bonuses(**overrides):
    bonuses = dict(DEFAULT_SKILL_BONUSES)
    bonuses.update(overrides)
    return bonuses


class BoxerModelValidationTests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.gym = create_starter_gym(
            manager=self.user, nombre="Club Norte", ubicacion="Madrid"
        )

    def test_skill_and_status_bounds(self):
        boxer = Boxer(gym=self.gym, nombre="Fuera", jab=101)
        with self.assertRaises(ValidationError):
            boxer.full_clean()
        boxer = Boxer(gym=self.gym, nombre="Ok", jab=100, energia=100)
        boxer.full_clean()  # no raise

    def test_technique_flags_must_be_lists(self):
        boxer = Boxer(gym=self.gym, nombre="Bad JSON", tecnicas_aprendidas="jab")
        with self.assertRaises(ValidationError):
            boxer.full_clean()

    def test_capacity_blocks_third_boxer(self):
        Boxer.objects.create(gym=self.gym, nombre="Uno")
        Boxer.objects.create(gym=self.gym, nombre="Dos")
        self.assertTrue(self.gym.is_at_capacity)
        with self.assertRaises(ValidationError):
            Boxer.objects.create(gym=self.gym, nombre="Tres")

    def test_weight_category_and_activity_choices(self):
        boxer = create_boxer(
            gym=self.gym,
            nombre="Lucho",
            apodo="El Toro",
            categoria_peso=WeightCategory.MEDIO,
            skill_bonuses=_valid_bonuses(),
        )
        self.assertEqual(boxer.categoria_peso, WeightCategory.MEDIO)
        self.assertEqual(boxer.estado, ActivityState.RESTING)
        self.assertEqual(boxer.apodo, "El Toro")
        self.assertTrue(16 <= boxer.edad <= 50)
        for field in CORE_SKILL_FIELDS:
            self.assertEqual(
                getattr(boxer, field),
                CREATION_SKILL_BASE + DEFAULT_SKILL_BONUSES[field],
            )
        self.assertIsInstance(boxer.tecnicas_aprendidas, list)
        self.assertTrue(boxer.tecnicas_aprendidas)


class SkillPoolTests(TestCase):
    def test_pool_must_spend_exact_points(self):
        with self.assertRaises(ValidationError):
            validate_skill_allocation({f: 0 for f in CORE_SKILL_FIELDS})
        cleaned = validate_skill_allocation(_valid_bonuses())
        self.assertEqual(sum(cleaned.values()), CREATION_SKILL_POOL)

    def test_negative_or_over_cap_rejected(self):
        with self.assertRaises(ValidationError):
            validate_skill_allocation(_valid_bonuses(jab=-1))
        with self.assertRaises(ValidationError):
            # 81 bonus + base 20 = 101
            bad = {f: 0 for f in CORE_SKILL_FIELDS}
            bad["jab"] = 81
            validate_skill_allocation(bad)

    def test_form_accepts_default_allocation(self):
        form = BoxerCreateForm(
            data={
                "nombre": "Ana",
                "apodo": "Rayo",
                "categoria_peso": WeightCategory.LIGERO,
                **{f"skill_{k}": v for k, v in DEFAULT_SKILL_BONUSES.items()},
            }
        )
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(form.cleaned_data["pool_total"], CREATION_SKILL_POOL)

    def test_form_rejects_wrong_pool_total(self):
        form = BoxerCreateForm(
            data={
                "nombre": "Ana",
                "categoria_peso": WeightCategory.LIGERO,
                **{f"skill_{k}": 0 for k in CORE_SKILL_FIELDS},
            }
        )
        self.assertFalse(form.is_valid())


@override_settings(MEDIA_ROOT="/tmp/boxing_manager_boxer_test_media")
class BoxerViewTests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.client.login(email="mgr@example.com", password="Str0ng-Pass-Word!")
        self.gym = create_starter_gym(
            manager=self.user, nombre="Vista Gym", ubicacion="Córdoba"
        )

    def test_create_boxer_shows_summary_and_detail(self):
        photo = SimpleUploadedFile("face.png", _tiny_png(), content_type="image/png")
        response = self.client.post(
            reverse("boxers:create", kwargs={"gym_id": self.gym.pk}),
            {
                "nombre": "Carla",
                "apodo": "La Pantera",
                "categoria_peso": WeightCategory.PLUMA,
                "foto": photo,
                **{f"skill_{k}": v for k, v in DEFAULT_SKILL_BONUSES.items()},
            },
        )
        self.assertEqual(response.status_code, 302)
        boxer = Boxer.objects.get(nombre="Carla")
        self.assertEqual(boxer.gym, self.gym)
        self.assertEqual(boxer.apodo, "La Pantera")
        self.assertTrue(boxer.foto)
        self.assertEqual(response.url, reverse("boxers:created", kwargs={"pk": boxer.pk}))

        summary = self.client.get(reverse("boxers:created", kwargs={"pk": boxer.pk}))
        self.assertEqual(summary.status_code, 200)
        self.assertContains(summary, "Carla")
        self.assertContains(summary, "La Pantera")

        detail = self.client.get(reverse("boxers:detail", kwargs={"pk": boxer.pk}))
        self.assertEqual(detail.status_code, 200)
        self.assertContains(detail, "Historial de combates")
        self.assertContains(detail, "Progreso de entrenamiento")
        self.assertContains(detail, boxer.get_estado_display())
        self.assertContains(detail, "skill-radar")

    def test_create_blocked_at_capacity(self):
        create_boxer(
            gym=self.gym,
            nombre="A",
            skill_bonuses=_valid_bonuses(),
        )
        create_boxer(
            gym=self.gym,
            nombre="B",
            skill_bonuses=_valid_bonuses(),
        )
        self.assertEqual(self.gym.boxers.count(), STARTER_CAPACITY)
        response = self.client.get(
            reverse("boxers:create", kwargs={"gym_id": self.gym.pk})
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, reverse("gyms:detail", kwargs={"pk": self.gym.pk}))

    def test_cannot_view_other_managers_boxer(self):
        other = _manager(username="other", email="other@example.com")
        other_gym = create_starter_gym(
            manager=other, nombre="Ajeno", ubicacion="Valencia"
        )
        boxer = create_boxer(
            gym=other_gym,
            nombre="Rival",
            skill_bonuses=_valid_bonuses(),
        )
        response = self.client.get(reverse("boxers:detail", kwargs={"pk": boxer.pk}))
        self.assertEqual(response.status_code, 404)

    def test_gym_detail_and_dashboard_link_to_create(self):
        detail = self.client.get(reverse("gyms:detail", kwargs={"pk": self.gym.pk}))
        self.assertContains(detail, reverse("boxers:create", kwargs={"gym_id": self.gym.pk}))
        dash = self.client.get(reverse("accounts:dashboard"))
        self.assertContains(dash, reverse("boxers:create", kwargs={"gym_id": self.gym.pk}))
