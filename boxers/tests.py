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
from .combat_catalog import GOLPES_SEED, GUARDIAS_SEED, POSTURAS_SEED
from .models import (
    CREATION_PRIMARY_BASE,
    CREATION_PRIMARY_POOL,
    MAX_GOLPES_PREFERIDOS,
    PRIMARY_FIELDS,
    TRAINING_LEVEL_CAP_RATIO,
    ActivityState,
    Boxer,
    ConfiguracionCombate,
    Golpe,
    Guardia,
    GuardiaPreferida,
    Postura,
    PosturaCombate,
    WeightCategory,
    clamp_stat,
    derive_stats_from_primary,
    training_level_cap_for,
)
from .default_rivals import (
    DEFAULT_RIVAL_SPECS,
    NPC_GYM_NOMBRE,
    seed_default_rivals,
)
from .names import SPANISH_BOXING_IDENTITIES, random_spanish_identity
from .services import create_boxer, deactivate_boxer, validate_skill_allocation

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
        boxer = Boxer(gym=self.gym, nombre="Fuera", fuerza=101)
        with self.assertRaises(ValidationError):
            boxer.full_clean()
        boxer = Boxer(gym=self.gym, nombre="Ok", fuerza=100, energia=100)
        boxer.full_clean()  # no raise

    def test_habilidades_must_be_object_with_lists(self):
        boxer = Boxer(gym=self.gym, nombre="Bad JSON", habilidades_especiales="jab")
        with self.assertRaises(ValidationError):
            boxer.full_clean()
        boxer = Boxer(
            gym=self.gym,
            nombre="Bad Lists",
            habilidades_especiales={"combos": "x", "defensas": [], "tecnicas": []},
        )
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
            postura_combate=PosturaCombate.ZURDA,
        )
        self.assertEqual(boxer.categoria_peso, WeightCategory.MEDIO)
        self.assertEqual(boxer.estado, ActivityState.RESTING)
        self.assertEqual(boxer.postura_actual.nombre, "Zurda")
        self.assertEqual(boxer.postura_combate, PosturaCombate.ZURDA)
        self.assertEqual(boxer.apodo, "El Toro")
        self.assertTrue(16 <= boxer.edad <= 50)
        for field in PRIMARY_FIELDS:
            self.assertEqual(
                getattr(boxer, field),
                CREATION_PRIMARY_BASE + DEFAULT_SKILL_BONUSES[field],
            )
        self.assertGreaterEqual(boxer.daño, 1)
        self.assertIsInstance(boxer.habilidades_especiales, dict)
        self.assertTrue(boxer.habilidades_especiales.get("tecnicas"))


class DerivedStatsFormulaTests(TestCase):
    """Step 2 — calcular_atributos_derivados + training-level caps."""

    def setUp(self):
        self.user = _manager(username="deriv", email="deriv@example.com")
        self.gym = create_starter_gym(
            manager=self.user, nombre="Deriv Gym", ubicacion="Bilbao"
        )

    def test_calcular_atributos_derivados_matches_daniel_formulas(self):
        boxer = Boxer(
            gym=self.gym,
            nombre="Fórmula",
            fuerza=50,
            agilidad=40,
            vitalidad=60,
            nivel_entrenamiento_daño=5,
            nivel_entrenamiento_velocidad=3,
            nivel_entrenamiento_resistencia=2,
            nivel_entrenamiento_defensa=4,
            nivel_entrenamiento_equilibrio=6,
        )
        values = boxer.calcular_atributos_derivados()
        expected_daño = clamp_stat(50 * 1.0 + 5)
        expected_vel = clamp_stat(40 * 1.0 + 3)
        expected_eq = clamp_stat(40 * 0.5 + 6)
        expected_res = clamp_stat(60 * 1.0 + 2)
        expected_def = clamp_stat(50 * 0.5 + 60 * 0.5 + 4)
        self.assertEqual(values["daño"], expected_daño)
        self.assertEqual(values["defensa"], expected_def)
        self.assertEqual(values["velocidad"], expected_vel)
        self.assertEqual(values["equilibrio"], expected_eq)
        self.assertEqual(values["resistencia"], expected_res)
        self.assertNotIn("tenacidad", values)
        self.assertNotIn("iniciativa", values)
        self.assertEqual(boxer.daño, expected_daño)

    def test_save_recalculates_derived(self):
        boxer = Boxer.objects.create(
            gym=self.gym, nombre="SaveCalc", fuerza=70, agilidad=30, vitalidad=50
        )
        expected = derive_stats_from_primary(70, 30, 50)
        self.assertEqual(boxer.daño, expected["daño"])
        self.assertEqual(boxer.equilibrio, expected["equilibrio"])
        self.assertEqual(boxer.resistencia, expected["resistencia"])

    def test_raise_training_level_respects_primary_cap(self):
        boxer = Boxer(
            gym=self.gym, nombre="Cap", fuerza=50, agilidad=50, vitalidad=50
        )
        cap = boxer.training_level_cap("daño")
        expected_cap = training_level_cap_for("daño", 50, 50, 50)
        self.assertEqual(cap, expected_cap)
        self.assertEqual(cap, int(round((50 * 1.0) * TRAINING_LEVEL_CAP_RATIO)))
        before, after = boxer.raise_training_level("daño", cap + 50)
        self.assertEqual(before, 0)
        self.assertEqual(after, cap)
        self.assertEqual(boxer.nivel_entrenamiento_daño, cap)
        # Equilibrio is trainable (capped by agilidad*0.5).
        eq_cap = boxer.training_level_cap("equilibrio")
        self.assertEqual(
            eq_cap, int(round((50 * 0.5) * TRAINING_LEVEL_CAP_RATIO))
        )
        before_eq, after_eq = boxer.raise_training_level("equilibrio", 10)
        self.assertEqual(before_eq, 0)
        self.assertEqual(after_eq, min(10, eq_cap))

    def test_training_level_feeds_derived_on_save(self):
        boxer = create_boxer(
            gym=self.gym, nombre="TrainGain", skill_bonuses=_valid_bonuses()
        )
        base_daño = boxer.daño
        boxer.raise_training_level("daño", 5)
        boxer.save()
        boxer.refresh_from_db()
        self.assertEqual(boxer.nivel_entrenamiento_daño, 5)
        self.assertEqual(boxer.daño, base_daño + 5)

    def test_equilibrio_training_feeds_derived_on_save(self):
        boxer = create_boxer(
            gym=self.gym, nombre="EqGain", skill_bonuses=_valid_bonuses()
        )
        base_eq = boxer.equilibrio
        boxer.raise_training_level("equilibrio", 4)
        boxer.save()
        boxer.refresh_from_db()
        self.assertEqual(boxer.nivel_entrenamiento_equilibrio, 4)
        self.assertEqual(boxer.equilibrio, base_eq + 4)


class SkillPoolTests(TestCase):
    def test_pool_must_spend_exact_points(self):
        with self.assertRaises(ValidationError):
            validate_skill_allocation({f: 0 for f in PRIMARY_FIELDS})
        cleaned = validate_skill_allocation(_valid_bonuses())
        self.assertEqual(sum(cleaned.values()), CREATION_PRIMARY_POOL)

    def test_negative_or_over_cap_rejected(self):
        with self.assertRaises(ValidationError):
            validate_skill_allocation(_valid_bonuses(fuerza=-1))
        with self.assertRaises(ValidationError):
            # 66 bonus + base 35 = 101
            bad = {f: 0 for f in PRIMARY_FIELDS}
            bad["fuerza"] = 66
            validate_skill_allocation(bad)

    def test_legacy_bonuses_fold_into_primaries(self):
        cleaned = validate_skill_allocation(
            {
                "jab": 10,
                "cross": 10,
                "hook": 5,
                "uppercut": 5,
                "defensa": 5,
                "movimiento": 5,
            }
        )
        self.assertEqual(sum(cleaned.values()), CREATION_PRIMARY_POOL)
        self.assertEqual(set(cleaned), set(PRIMARY_FIELDS))

    def test_form_accepts_default_allocation(self):
        form = BoxerCreateForm(
            data={
                "nombre": "Ana",
                "apodo": "Rayo",
                "categoria_peso": WeightCategory.LIGERO,
                "postura_actual": Postura.objects.get(nombre="Ortodoxa").pk,
                "guardia_actual": Guardia.objects.get(nombre="Clásica").pk,
                **{f"skill_{k}": v for k, v in DEFAULT_SKILL_BONUSES.items()},
            }
        )
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(form.cleaned_data["pool_total"], CREATION_PRIMARY_POOL)

    def test_form_rejects_wrong_pool_total(self):
        form = BoxerCreateForm(
            data={
                "nombre": "Ana",
                "categoria_peso": WeightCategory.LIGERO,
                "postura_actual": Postura.objects.get(nombre="Ortodoxa").pk,
                "guardia_actual": Guardia.objects.get(nombre="Alta").pk,
                **{f"skill_{k}": 0 for k in PRIMARY_FIELDS},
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
                "postura_actual": Postura.objects.get(nombre="Agachada").pk,
                "guardia_actual": Guardia.objects.get(nombre="Peek-a-Boo").pk,
                "foto": photo,
                **{f"skill_{k}": v for k, v in DEFAULT_SKILL_BONUSES.items()},
            },
        )
        self.assertEqual(response.status_code, 302)
        boxer = Boxer.objects.get(nombre="Carla")
        self.assertEqual(boxer.gym, self.gym)
        self.assertEqual(boxer.apodo, "La Pantera")
        self.assertEqual(boxer.postura_actual.nombre, "Agachada")
        self.assertEqual(boxer.guardia_actual.nombre, "Peek-a-Boo")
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
        self.assertContains(detail, 'id="react-boxer-profile-root"')
        self.assertContains(detail, boxer.get_postura_combate_display())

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

    def test_detail_mounts_react_profile_root(self):
        boxer = create_boxer(
            gym=self.gym,
            nombre="ReactProfile",
            skill_bonuses=_valid_bonuses(),
        )
        detail = self.client.get(reverse("boxers:detail", kwargs={"pk": boxer.pk}))
        self.assertEqual(detail.status_code, 200)
        self.assertContains(detail, 'id="react-boxer-profile-root"')
        self.assertContains(detail, f'data-boxer-id="{boxer.pk}"')
        self.assertContains(detail, "Historial de combates")


class BoxerProfileApiTests(TestCase):
    def setUp(self):
        self.user = _manager(username="api", email="api@example.com")
        self.gym = create_starter_gym(
            manager=self.user, nombre="API Perfil", ubicacion="Talca"
        )
        self.boxer = create_boxer(
            gym=self.gym,
            nombre="Perfil",
            skill_bonuses=_valid_bonuses(),
            postura_combate=PosturaCombate.AGACHADA,
        )

    def test_api_requires_auth(self):
        response = self.client.get(
            reverse("boxers:api_profile", kwargs={"pk": self.boxer.pk})
        )
        self.assertEqual(response.status_code, 401)

    def test_api_returns_primary_simulation_style(self):
        self.client.login(email="api@example.com", password="Str0ng-Pass-Word!")
        response = self.client.get(
            reverse("boxers:api_profile", kwargs={"pk": self.boxer.pk})
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["primary_label"], "Base")
        self.assertEqual(
            [row["key"] for row in payload["primary"]],
            ["fuerza", "agilidad", "vitalidad"],
        )
        self.assertEqual(len(payload["simulation"]), 5)
        self.assertEqual(
            [row["key"] for row in payload["simulation"]],
            ["daño", "defensa", "velocidad", "equilibrio", "resistencia"],
        )
        for row in payload["simulation"]:
            self.assertIn("formula", row)
            self.assertIn("=", row["formula"])
        self.assertEqual(payload["postura_combate"], PosturaCombate.AGACHADA)
        self.assertIn("guardia_preferida", payload)
        self.assertIn("catalog", payload)
        self.assertEqual(len(payload["catalog"]["guardias"]), 4)
        self.assertEqual(len(payload["catalog"]["posturas"]), 3)
        self.assertEqual(len(payload["catalog"]["golpes"]), 6)
        self.assertEqual(payload["catalog"]["max_golpes_preferidos"], 2)
        self.assertTrue(any(h["bucket"] == "tecnicas" for h in payload["habilidades"]))
        self.assertIn("energy_cost", payload["habilidades"][0])
        self.assertIn("costo_energia", payload["habilidades"][0])
        self.assertIsInstance(payload["habilidades"][0]["costo_energia"], int)

    def test_api_patch_updates_style_fks(self):
        self.client.login(email="api@example.com", password="Str0ng-Pass-Word!")
        alta = Guardia.objects.get(nombre="Alta")
        zurda = Postura.objects.get(nombre="Zurda")
        jab = Golpe.objects.get(nombre="Jab")
        hook = Golpe.objects.get(nombre="Hook")
        url = reverse("boxers:api_profile", kwargs={"pk": self.boxer.pk})
        response = self.client.patch(
            url,
            data={
                "guardia_actual_id": alta.pk,
                "postura_actual_id": zurda.pk,
                "golpes_preferidos": [jab.pk, hook.pk],
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["guardia_actual_id"], alta.pk)
        self.assertEqual(payload["postura_actual_id"], zurda.pk)
        self.assertCountEqual(
            [g["nombre"] for g in payload["golpes_preferidos"]],
            ["Jab", "Hook"],
        )
        self.boxer.refresh_from_db()
        self.assertEqual(self.boxer.guardia_actual_id, alta.pk)
        self.assertEqual(self.boxer.postura_actual_id, zurda.pk)
        self.assertCountEqual(
            list(self.boxer.golpes_preferidos.values_list("nombre", flat=True)),
            ["Jab", "Hook"],
        )

    def test_api_patch_rejects_three_golpes(self):
        self.client.login(email="api@example.com", password="Str0ng-Pass-Word!")
        ids = list(Golpe.objects.values_list("pk", flat=True)[:3])
        response = self.client.patch(
            reverse("boxers:api_profile", kwargs={"pk": self.boxer.pk}),
            data={"golpes_preferidos": ids},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "validation_error")


class CombatCatalogSeedTests(TestCase):
    """PASO 2 — Guardia / Postura / Golpe seeded by migration."""

    def test_guardias_seeded(self):
        self.assertEqual(Guardia.objects.count(), 4)
        names = set(Guardia.objects.values_list("nombre", flat=True))
        self.assertEqual(names, {row["nombre"] for row in GUARDIAS_SEED})
        alta = Guardia.objects.get(nombre="Alta")
        self.assertAlmostEqual(alta.bonificacion_defensa, 0.15)
        self.assertAlmostEqual(alta.penalizacion_velocidad, 0.10)
        self.assertAlmostEqual(alta.penalizacion_daño, 0.05)
        philly = Guardia.objects.get(nombre="Philly Shell")
        self.assertAlmostEqual(philly.bonificacion_defensa, 0.20)
        self.assertAlmostEqual(philly.bonificacion_daño, 0.10)
        self.assertAlmostEqual(philly.penalizacion_defensa, 0.15)
        peek = Guardia.objects.get(nombre="Peek-a-Boo")
        self.assertAlmostEqual(peek.bonificacion_velocidad, 0.15)
        self.assertAlmostEqual(peek.bonificacion_daño, 0.10)
        self.assertAlmostEqual(peek.penalizacion_defensa, 0.15)

    def test_posturas_seeded(self):
        self.assertEqual(Postura.objects.count(), 3)
        zurda = Postura.objects.get(nombre="Zurda")
        self.assertAlmostEqual(zurda.bonificacion_daño, 0.10)
        self.assertAlmostEqual(zurda.bonificacion_velocidad, 0.05)
        self.assertAlmostEqual(zurda.penalizacion_defensa, 0.10)
        agachada = Postura.objects.get(nombre="Agachada")
        self.assertAlmostEqual(agachada.bonificacion_defensa, 0.15)
        self.assertAlmostEqual(agachada.bonificacion_daño, 0.10)
        self.assertAlmostEqual(agachada.penalizacion_velocidad, 0.15)
        self.assertIn("alcance", agachada.descripcion_desventajas.lower())
        names = set(Postura.objects.values_list("nombre", flat=True))
        self.assertEqual(names, {row["nombre"] for row in POSTURAS_SEED})

    def test_golpes_seeded(self):
        self.assertEqual(Golpe.objects.count(), 6)
        jab = Golpe.objects.get(nombre="Jab")
        self.assertEqual(jab.costo_energia, 5)
        self.assertEqual(jab.daño_base, 10)
        self.assertEqual(jab.velocidad_ejecucion, 10)
        self.assertAlmostEqual(jab.probabilidad_acierto, 0.85)
        overhand = Golpe.objects.get(nombre="Overhand")
        self.assertEqual(overhand.costo_energia, 30)
        self.assertEqual(overhand.daño_base, 45)
        self.assertEqual(overhand.velocidad_ejecucion, 3)
        self.assertAlmostEqual(overhand.probabilidad_acierto, 0.50)
        names = set(Golpe.objects.values_list("nombre", flat=True))
        self.assertEqual(names, {row["nombre"] for row in GOLPES_SEED})

    def test_boxer_fks_point_at_catalog(self):
        """PASO 3 wires Boxer → catalog FKs / M2M."""
        field_names = {f.name for f in Boxer._meta.get_fields()}
        self.assertIn("guardia_actual", field_names)
        self.assertIn("postura_actual", field_names)
        self.assertIn("golpes_preferidos", field_names)
        self.assertNotIn("guardia_preferida", field_names)
        self.assertNotIn("postura_combate", {f.name for f in Boxer._meta.fields})


class Paso3BoxerStyleTests(TestCase):
    def setUp(self):
        self.user = _manager(username="paso3", email="paso3@example.com")
        self.gym = create_starter_gym(
            manager=self.user, nombre="Paso3 Gym", ubicacion="Linares"
        )

    def test_create_maps_legacy_slugs_to_catalog(self):
        boxer = create_boxer(
            gym=self.gym,
            nombre="Map",
            skill_bonuses=_valid_bonuses(),
            postura_combate=PosturaCombate.ZURDA,
            guardia_preferida=GuardiaPreferida.PHILLY_SHELL,
        )
        self.assertEqual(boxer.postura_actual.nombre, "Zurda")
        self.assertEqual(boxer.guardia_actual.nombre, "Philly Shell")
        self.assertEqual(boxer.guardia_preferida, GuardiaPreferida.PHILLY_SHELL)

    def test_golpes_preferidos_max_two(self):
        boxer = create_boxer(
            gym=self.gym, nombre="Punches", skill_bonuses=_valid_bonuses()
        )
        golpes = list(Golpe.objects.all()[:3])
        self.assertEqual(len(golpes), 3)
        with self.assertRaises(ValidationError):
            boxer.set_golpes_preferidos(golpes)
        boxer.set_golpes_preferidos(golpes[:MAX_GOLPES_PREFERIDOS])
        self.assertEqual(boxer.golpes_preferidos.count(), 2)

    def test_configuracion_combate_unique_per_match(self):
        from matches.models import Match, MatchType
        from datetime import date

        boxer = create_boxer(
            gym=self.gym, nombre="CfgA", skill_bonuses=_valid_bonuses()
        )
        other = create_boxer(
            gym=self.gym, nombre="CfgB", skill_bonuses=_valid_bonuses()
        )
        match = Match.objects.create(
            boxer_a=boxer,
            boxer_b=other,
            scheduled_date=date.today(),
            match_type=MatchType.AMISTOSO,
        )
        ConfiguracionCombate.objects.create(
            boxeador=boxer,
            combate=match,
            guardia_elegida=boxer.guardia_actual,
            postura_elegida=boxer.postura_actual,
            golpe_1=Golpe.objects.get(nombre="Jab"),
            golpe_2=Golpe.objects.get(nombre="Cross"),
        )
        from django.db import IntegrityError

        with self.assertRaises(IntegrityError):
            ConfiguracionCombate.objects.create(
                boxeador=boxer,
                combate=match,
                guardia_elegida=boxer.guardia_actual,
                postura_elegida=boxer.postura_actual,
            )


class RandomNameTests(TestCase):
    def test_random_spanish_identity_has_nombre_and_apodo(self):
        identity = random_spanish_identity()
        self.assertIn(identity, SPANISH_BOXING_IDENTITIES)
        self.assertTrue(identity["nombre"].strip())
        self.assertTrue(identity["apodo"].strip())

    def test_api_random_name_requires_login_and_returns_json(self):
        response = self.client.get(reverse("boxers:api_random_name"))
        self.assertEqual(response.status_code, 302)
        user = _manager(username="rnd", email="rnd@example.com")
        self.client.login(email="rnd@example.com", password="Str0ng-Pass-Word!")
        response = self.client.get(reverse("boxers:api_random_name"))
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["nombre"])
        self.assertTrue(payload["apodo"])
        self.assertTrue(
            any(
                row["nombre"] == payload["nombre"] and row["apodo"] == payload["apodo"]
                for row in SPANISH_BOXING_IDENTITIES
            )
        )


@override_settings(MEDIA_ROOT="/tmp/boxing_manager_boxer_test_media")
class BoxerDeleteTests(TestCase):
    def setUp(self):
        self.user = _manager(username="del", email="del@example.com")
        self.client.login(email="del@example.com", password="Str0ng-Pass-Word!")
        self.gym = create_starter_gym(
            manager=self.user, nombre="Delete Gym", ubicacion="Sevilla"
        )
        self.boxer = create_boxer(
            gym=self.gym,
            nombre="Para Borrar",
            skill_bonuses=_valid_bonuses(),
        )

    def test_delete_soft_deactivates_and_frees_slot(self):
        create_boxer(
            gym=self.gym,
            nombre="Segundo",
            skill_bonuses=_valid_bonuses(),
        )
        self.assertTrue(self.gym.is_at_capacity)
        response = self.client.post(
            reverse("boxers:delete", kwargs={"pk": self.boxer.pk})
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, reverse("gyms:detail", kwargs={"pk": self.gym.pk}))
        self.boxer.refresh_from_db()
        self.assertFalse(self.boxer.activo)
        self.gym.refresh_from_db()
        self.assertFalse(self.gym.is_at_capacity)

    def test_delete_blocked_with_pending_match(self):
        other = create_boxer(
            gym=self.gym,
            nombre="Rival Local",
            skill_bonuses=_valid_bonuses(),
        )
        from datetime import date

        from matches.models import Match, MatchType

        Match.objects.create(
            boxer_a=self.boxer,
            boxer_b=other,
            scheduled_date=date(2026, 11, 16),
            match_type=MatchType.AMISTOSO,
        )
        response = self.client.post(
            reverse("boxers:delete", kwargs={"pk": self.boxer.pk})
        )
        self.assertEqual(response.status_code, 302)
        self.assertEqual(
            response.url, reverse("boxers:detail", kwargs={"pk": self.boxer.pk})
        )
        self.boxer.refresh_from_db()
        self.assertTrue(self.boxer.activo)

    def test_cannot_delete_other_managers_boxer(self):
        other = _manager(username="otherdel", email="otherdel@example.com")
        other_gym = create_starter_gym(
            manager=other, nombre="Ajeno Del", ubicacion="Murcia"
        )
        foreign = create_boxer(
            gym=other_gym,
            nombre="Ajeno",
            skill_bonuses=_valid_bonuses(),
        )
        response = self.client.post(
            reverse("boxers:delete", kwargs={"pk": foreign.pk})
        )
        self.assertEqual(response.status_code, 404)

    def test_deactivate_service_idempotent(self):
        deactivate_boxer(self.boxer)
        deactivate_boxer(self.boxer)
        self.boxer.refresh_from_db()
        self.assertFalse(self.boxer.activo)


class DefaultRivalsTests(TestCase):
    def test_seed_creates_two_distinct_npc_boxers(self):
        rivals = seed_default_rivals()
        self.assertEqual(len(rivals), 2)
        again = seed_default_rivals()
        self.assertEqual(len(again), 2)
        self.assertEqual(
            {b.pk for b in rivals},
            {b.pk for b in again},
        )
        names = {(b.nombre, b.apodo) for b in rivals}
        expected = {(s["nombre"], s["apodo"]) for s in DEFAULT_RIVAL_SPECS}
        self.assertEqual(names, expected)
        styles = {
            (b.postura_actual.nombre, b.guardia_actual.nombre) for b in rivals
        }
        self.assertEqual(len(styles), 2)
        for boxer in rivals:
            self.assertTrue(boxer.activo)
            self.assertEqual(boxer.gym.nombre, NPC_GYM_NOMBRE)

    def test_create_form_shows_catalog_descriptions(self):
        user = _manager(username="desc", email="desc@example.com")
        self.client.login(email="desc@example.com", password="Str0ng-Pass-Word!")
        gym = create_starter_gym(
            manager=user, nombre="Desc Gym", ubicacion="Cádiz"
        )
        response = self.client.get(
            reverse("boxers:create", kwargs={"gym_id": gym.pk})
        )
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Nombre al azar")
        self.assertContains(response, "Protege la cabeza")
        self.assertContains(response, "Southpaw")
        self.assertContains(response, "Golpe recto rápido")
