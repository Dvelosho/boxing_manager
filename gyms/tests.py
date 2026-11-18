"""Gym create / detail / capacity / staff tests (SQLite)."""

import io

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image

from allauth.account.models import EmailAddress

from boxers.models import Boxer

from .models import (
    STARTER_CAPACITY,
    STARTER_RESOURCES,
    Gym,
    GymFacility,
)
from .services import create_starter_gym

User = get_user_model()


def _tiny_png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (1, 1), color=(200, 40, 40)).save(buf, format="PNG")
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


class StarterGymModelTests(TestCase):
    def test_create_starter_gym_seeds_resources_capacity_and_facilities(self):
        user = _manager()
        gym = create_starter_gym(
            manager=user,
            nombre="Club Sur",
            ubicacion="Sevilla",
            descripcion="Gym de barrio",
        )
        self.assertEqual(gym.capacidad_maxima, STARTER_CAPACITY)
        self.assertEqual(gym.recursos, STARTER_RESOURCES)
        self.assertEqual(gym.calidad_entrenamiento, 1)
        self.assertEqual(gym.kinesiologo, "")
        self.assertEqual(gym.nutricionista, "")
        self.assertFalse(gym.has_kinesiologo)
        self.assertFalse(gym.has_nutricionista)
        codes = set(gym.facilities.values_list("codigo", flat=True))
        self.assertEqual(codes, {"ring", "bags", "locker"})

    def test_capacity_blocks_third_boxer(self):
        user = _manager(username="cap", email="cap@example.com")
        gym = create_starter_gym(manager=user, nombre="Pequeño", ubicacion="Bilbao")
        Boxer.objects.create(gym=gym, nombre="Uno")
        Boxer.objects.create(gym=gym, nombre="Dos")
        self.assertTrue(gym.is_at_capacity)
        with self.assertRaises(ValidationError):
            Boxer.objects.create(gym=gym, nombre="Tres")

    def test_upgrade_hooks_raise_capacity_and_quality(self):
        user = _manager(username="up", email="up@example.com")
        gym = create_starter_gym(manager=user, nombre="Mejorable", ubicacion="Vigo")
        gym.apply_capacity_upgrade(1)
        gym.apply_training_upgrade(1)
        gym.save()
        gym.refresh_from_db()
        self.assertEqual(gym.capacidad_maxima, STARTER_CAPACITY + 1)
        self.assertEqual(gym.upgrade_capacity_level, 1)
        self.assertEqual(gym.calidad_entrenamiento, 2)
        self.assertEqual(gym.upgrade_training_level, 1)
        Boxer.objects.create(gym=gym, nombre="A")
        Boxer.objects.create(gym=gym, nombre="B")
        Boxer.objects.create(gym=gym, nombre="C")  # now allowed
        self.assertEqual(gym.boxers.count(), 3)

    def test_staff_slots(self):
        user = _manager(username="staff", email="staff@example.com")
        gym = create_starter_gym(manager=user, nombre="Staff Gym", ubicacion="León")
        gym.kinesiologo = "Dra. Ruiz"
        gym.nutricionista = "Lic. Pérez"
        gym.save()
        gym.refresh_from_db()
        self.assertTrue(gym.has_kinesiologo)
        self.assertTrue(gym.has_nutricionista)


@override_settings(
    MEDIA_ROOT="/tmp/boxing_manager_test_media",
)
class GymViewsTests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.client.login(email="mgr@example.com", password="Str0ng-Pass-Word!")

    def test_after_login_redirects_to_create_when_no_gym(self):
        response = self.client.get(reverse("gyms:after_login"))
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, reverse("gyms:create"))

    def test_dashboard_redirects_to_create_when_no_gym(self):
        response = self.client.get(reverse("accounts:dashboard"))
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, reverse("gyms:create"))

    def test_create_gym_assigns_starter_and_shows_detail(self):
        logo = SimpleUploadedFile("logo.png", _tiny_png(), content_type="image/png")
        response = self.client.post(
            reverse("gyms:create"),
            {
                "nombre": "Puño de Oro",
                "ubicacion": "Madrid",
                "descripcion": "Gym starter",
                "logo": logo,
            },
        )
        self.assertEqual(response.status_code, 302)
        gym = Gym.objects.get(nombre="Puño de Oro")
        self.assertEqual(gym.manager, self.user)
        self.assertEqual(gym.capacidad_maxima, STARTER_CAPACITY)
        self.assertEqual(gym.recursos, STARTER_RESOURCES)
        self.assertTrue(gym.logo)
        self.assertEqual(GymFacility.objects.filter(gym=gym).count(), 3)
        self.assertEqual(response.url, reverse("gyms:detail", kwargs={"pk": gym.pk}))

        detail = self.client.get(reverse("gyms:detail", kwargs={"pk": gym.pk}))
        self.assertEqual(detail.status_code, 200)
        self.assertContains(detail, "Puño de Oro")
        self.assertContains(detail, "0 / 2")
        self.assertContains(detail, "Ring básico")
        self.assertContains(detail, "plaza vacante")
        self.assertContains(detail, "Próximamente")

    def test_cannot_view_other_managers_gym(self):
        other = _manager(username="other", email="other@example.com")
        gym = create_starter_gym(manager=other, nombre="Ajeno", ubicacion="Valencia")
        response = self.client.get(reverse("gyms:detail", kwargs={"pk": gym.pk}))
        self.assertEqual(response.status_code, 404)

    def test_train_and_buy_upgrade_stubs(self):
        gym = create_starter_gym(manager=self.user, nombre="Acciones", ubicacion="Cádiz")
        train = self.client.post(reverse("gyms:train", kwargs={"pk": gym.pk}))
        self.assertEqual(train.status_code, 302)
        self.assertEqual(
            train.url, reverse("training:gym_hub", kwargs={"gym_id": gym.pk})
        )
        buy = self.client.post(
            reverse("gyms:buy_upgrade", kwargs={"pk": gym.pk}),
            {"upgrade_code": "capacity_plus_1"},
        )
        self.assertEqual(buy.status_code, 302)

    def test_dashboard_links_to_gym_detail(self):
        gym = create_starter_gym(manager=self.user, nombre="Linkable", ubicacion="Oviedo")
        response = self.client.get(reverse("accounts:dashboard"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, reverse("gyms:detail", kwargs={"pk": gym.pk}))
        self.assertContains(response, reverse("gyms:create"))
