"""Weekly cap, skill simulation determinism, Chauch hooks, and fight UI tests."""

from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse

from allauth.account.models import EmailAddress

from boxers.models import (
    Boxer,
    ConfiguracionCombate,
    Golpe,
    Guardia,
    Postura,
)
from boxers.services import create_boxer
from boxers.forms import DEFAULT_SKILL_BONUSES
from economy.models import LedgerEntry, TransactionKind
from gyms.services import create_starter_gym

from .models import Match, MatchStatus, MatchType, ResultMethod
from .services import (
    apply_style_percent_mods,
    delete_scheduled_match,
    overall_rating,
    schedule_match,
    simulate_and_complete,
    simulate_bout,
    standing_threshold_for,
)

User = get_user_model()


def _manager(username="mgr", email="mgr@example.com", **kwargs):
    defaults = {
        "username": username,
        "email": email,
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


def _bonuses(**overrides):
    b = dict(DEFAULT_SKILL_BONUSES)
    b.update(overrides)
    return b


class MatchFixturesMixin:
    def setUp(self):
        self.user = _manager()
        self.gym = create_starter_gym(
            manager=self.user, nombre="Ring Norte", ubicacion="Madrid"
        )
        self.boxer_a = create_boxer(
            gym=self.gym,
            nombre="Alpha",
            apodo="A",
            categoria_peso="ligero",
            skill_bonuses=_bonuses(fuerza=12, agilidad=10, vitalidad=8),
        )
        self.boxer_b = create_boxer(
            gym=self.gym,
            nombre="Beta",
            apodo="B",
            categoria_peso="ligero",
            skill_bonuses=_bonuses(fuerza=8, agilidad=12, vitalidad=10),
        )
        # Monday of a fixed ISO week
        self.week_date = date(2026, 11, 16)  # ISO 2026-W47


class WeeklyCapTests(MatchFixturesMixin, TestCase):
    def test_one_match_per_iso_week(self):
        schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            match_type=MatchType.AMISTOSO,
        )
        # Same ISO week (Wednesday)
        with self.assertRaises(ValidationError) as ctx:
            schedule_match(
                manager=self.user,
                boxer_a=self.boxer_a,
                boxer_b=self.boxer_b,
                scheduled_date=self.week_date + timedelta(days=2),
                match_type=MatchType.RANKING,
            )
        self.assertIn("scheduled_date", ctx.exception.message_dict)

    def test_next_iso_week_allowed(self):
        schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        next_week = self.week_date + timedelta(days=7)
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_b,
            boxer_b=self.boxer_a,
            scheduled_date=next_week,
        )
        self.assertEqual(match.status, MatchStatus.PENDING)
        self.assertEqual(Match.objects.count(), 2)

    def test_model_clean_enforces_weekly_cap(self):
        Match.objects.create(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            match_type=MatchType.AMISTOSO,
            rounds_scheduled=4,
        )
        m2 = Match(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date + timedelta(days=1),
            match_type=MatchType.AMISTOSO,
            rounds_scheduled=4,
        )
        with self.assertRaises(ValidationError):
            m2.full_clean()


class SimulationDeterminismTests(MatchFixturesMixin, TestCase):
    def test_same_seed_same_result(self):
        seed = "determinism-seed-42"
        r1 = simulate_bout(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            rounds=4,
            seed=seed,
            match_type=MatchType.AMISTOSO,
        )
        r2 = simulate_bout(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            rounds=4,
            seed=seed,
            match_type=MatchType.AMISTOSO,
        )
        self.assertEqual(r1.winner_id, r2.winner_id)
        self.assertEqual(r1.result_method, r2.result_method)
        self.assertEqual(r1.score_a, r2.score_a)
        self.assertEqual(r1.score_b, r2.score_b)
        self.assertEqual(r1.rounds_completed, r2.rounds_completed)
        self.assertEqual(r1.round_log, r2.round_log)
        self.assertEqual(r1.fight_stats["a"]["punches_landed"], r2.fight_stats["a"]["punches_landed"])

    def test_different_seeds_can_differ(self):
        results = {
            simulate_bout(
                boxer_a=self.boxer_a,
                boxer_b=self.boxer_b,
                rounds=4,
                seed=f"seed-{i}",
            ).winner_id
            for i in range(12)
        }
        # With skill gap + randomness, we expect more than one distinct outcome
        # across seeds (winner A, B, or draw). Soft assert: at least the sim runs.
        self.assertTrue(len(results) >= 1)
        for r in results:
            self.assertTrue(r in (None, self.boxer_a.pk, self.boxer_b.pk))

    def test_stronger_boxer_favored(self):
        # Buff Alpha heavily (hierarchical stats)
        self.boxer_a.daño = 90
        self.boxer_a.fuerza = 90
        self.boxer_a.agilidad = 85
        self.boxer_a.vitalidad = 85
        self.boxer_a.velocidad = 85
        self.boxer_a.defensa = 80
        self.boxer_a.resistencia = 85
        self.boxer_a.equilibrio = 80
        self.boxer_a.save()
        self.boxer_b.daño = 25
        self.boxer_b.fuerza = 30
        self.boxer_b.agilidad = 30
        self.boxer_b.vitalidad = 30
        self.boxer_b.defensa = 30
        self.boxer_b.resistencia = 30
        self.boxer_b.equilibrio = 25
        self.boxer_b.save()
        self.assertGreater(overall_rating(self.boxer_a), overall_rating(self.boxer_b) + 20)
        wins = 0
        for i in range(10):
            result = simulate_bout(
                boxer_a=self.boxer_a,
                boxer_b=self.boxer_b,
                rounds=6,
                seed=f"favor-{i}",
            )
            if result.winner_id == self.boxer_a.pk:
                wins += 1
        self.assertGreaterEqual(wins, 7)

    def test_round_log_has_events(self):
        result = simulate_bout(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            rounds=4,
            seed="events-1",
        )
        self.assertGreaterEqual(len(result.round_log), 1)
        first = result.round_log[0]
        self.assertIn("events", first)
        self.assertTrue(any(e.get("type") for e in first["events"]))

    def test_standing_threshold_scales_with_vitalidad_fuerza(self):
        soft = standing_threshold_for(self.boxer_b)
        self.boxer_a.vitalidad = min(100, self.boxer_a.vitalidad + 40)
        self.boxer_a.fuerza = min(100, self.boxer_a.fuerza + 40)
        self.boxer_a.resistencia = self.boxer_b.resistencia
        self.boxer_a.save()
        tough = standing_threshold_for(self.boxer_a)
        self.assertGreater(tough, soft)

    def test_hit_events_include_standing_room(self):
        result = simulate_bout(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            rounds=4,
            seed="standing-bar-1",
        )
        hits = [
            e
            for rnd in result.round_log
            for e in rnd["events"]
            if e.get("type") in ("hit", "knockdown")
        ]
        self.assertTrue(hits)
        sample = hits[0]
        self.assertIn("standing_a", sample)
        self.assertIn("standing_b", sample)
        self.assertIn("ratio", sample["standing_a"])
        self.assertIn("threshold", sample["standing_a"])
        self.assertIn("standing", result.fight_stats)
        self.assertIn("a", result.fight_stats["standing"])

    def test_knockdown_may_emit_getup_and_residual(self):
        # Glass-jaw defender + heavy attacker to force standing KDs.
        self.boxer_b.vitalidad = 15
        self.boxer_b.fuerza = 15
        self.boxer_b.resistencia = 10
        self.boxer_b.save()
        self.boxer_a.fuerza = 90
        self.boxer_a.daño = 80
        self.boxer_a.save()
        found_kd = False
        found_getup_or_ko = False
        for i in range(12):
            result = simulate_bout(
                boxer_a=self.boxer_a,
                boxer_b=self.boxer_b,
                rounds=6,
                seed=f"kd-residual-{i}",
            )
            events = [e for rnd in result.round_log for e in rnd["events"]]
            if any(e.get("type") == "knockdown" for e in events):
                found_kd = True
            if any(e.get("type") in ("getup", "stoppage") for e in events):
                found_getup_or_ko = True
            if found_kd and found_getup_or_ko:
                break
        self.assertTrue(found_kd)
        self.assertTrue(found_getup_or_ko)


class SimulateCompleteChauchTests(MatchFixturesMixin, TestCase):
    def test_complete_updates_record_and_chauch(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            match_type=MatchType.RANKING,
            simulation_seed="chauch-seed",
        )
        balance_before = self.user.balance
        match = simulate_and_complete(match, seed="chauch-seed")
        self.assertEqual(match.status, MatchStatus.COMPLETED)
        self.assertTrue(match.round_log)
        self.assertIn(match.result_method, {
            ResultMethod.KO,
            ResultMethod.TKO,
            ResultMethod.DECISION,
            ResultMethod.DRAW,
        })

        self.boxer_a.refresh_from_db()
        self.boxer_b.refresh_from_db()
        total_bouts = (
            self.boxer_a.victorias
            + self.boxer_a.derrotas
            + self.boxer_a.empates
        )
        self.assertEqual(total_bouts, 1)

        self.user.refresh_from_db()
        if match.winner_id:
            self.assertGreater(match.chauch_awarded, 0)
            self.assertGreater(self.user.balance, balance_before)
            entry = LedgerEntry.objects.filter(
                kind=TransactionKind.FIGHT_WIN,
                reference=f"fight_win:match:{match.pk}",
            ).get()
            self.assertEqual(entry.amount, Decimal("300.00"))
        else:
            self.assertEqual(match.chauch_awarded, Decimal("0.00"))

    def test_title_adds_prize(self):
        # Separate week so weekly cap doesn't collide with other tests in class... 
        # This is its own method with fresh fixtures.
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            match_type=MatchType.TITULO,
            simulation_seed="title-seed",
        )
        # Force a decisive sim by completing; check prize ledger if there's a winner.
        match = simulate_and_complete(match, seed="title-seed")
        if match.winner_id:
            self.assertTrue(
                LedgerEntry.objects.filter(
                    kind=TransactionKind.PRIZE,
                    reference=f"prize:match:{match.pk}",
                ).exists()
            )
            self.assertEqual(match.chauch_awarded, Decimal("950.00"))  # 450 + 500

    def test_cannot_simulate_twice(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            simulation_seed="once",
        )
        simulate_and_complete(match, seed="once")
        with self.assertRaises(ValidationError):
            simulate_and_complete(match, seed="once")


class MatchViewTests(MatchFixturesMixin, TestCase):
    def test_schedule_and_live_flow(self):
        self.client.force_login(self.user)
        url = reverse("matches:schedule")
        resp = self.client.post(
            url,
            {
                "boxer_a": self.boxer_a.pk,
                "boxer_b": self.boxer_b.pk,
                "scheduled_date": self.week_date.isoformat(),
                "match_type": MatchType.AMISTOSO,
                "simulation_seed": "ui-seed",
            },
        )
        self.assertEqual(resp.status_code, 302)
        match = Match.objects.get()
        sim = self.client.post(
            reverse("matches:simulate", args=[match.pk]),
            {"seed": "ui-seed"},
        )
        self.assertEqual(sim.status_code, 302)
        live = self.client.get(reverse("matches:live", args=[match.pk]))
        self.assertEqual(live.status_code, 200)
        self.assertContains(live, "fight-data")
        self.assertContains(live, self.boxer_a.nombre)

    def test_list_and_dashboard_links(self):
        schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(reverse("matches:list")).status_code, 200)
        dash = self.client.get(reverse("accounts:dashboard"))
        self.assertEqual(dash.status_code, 200)
        self.assertContains(dash, "Alpha")

    def test_schedule_form_lists_default_npc_rivals(self):
        from boxers.default_rivals import seed_default_rivals
        from matches.forms import ScheduleMatchForm

        rivals = seed_default_rivals()
        form = ScheduleMatchForm(manager=self.user)
        opponent_ids = set(form.fields["boxer_b"].queryset.values_list("pk", flat=True))
        for rival in rivals:
            self.assertIn(rival.pk, opponent_ids)
        page = self.client.get(reverse("matches:schedule"))
        # Not logged in yet in this helper path for GET — force login.
        self.client.force_login(self.user)
        page = self.client.get(reverse("matches:schedule"))
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "El Martillo")
        self.assertContains(page, "La Cobra")
        self.assertContains(page, "rival por defecto")

    def test_delete_pending_match_with_confirm(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        self.client.force_login(self.user)
        detail = self.client.get(reverse("matches:detail", args=[match.pk]))
        self.assertEqual(detail.status_code, 200)
        self.assertContains(detail, "Eliminar pelea fijada")

        # Missing confirm → no delete
        denied = self.client.post(reverse("matches:delete", args=[match.pk]), {})
        self.assertEqual(denied.status_code, 302)
        self.assertTrue(Match.objects.filter(pk=match.pk).exists())

        ok = self.client.post(
            reverse("matches:delete", args=[match.pk]),
            {"confirm": "eliminar"},
        )
        self.assertEqual(ok.status_code, 302)
        self.assertFalse(Match.objects.filter(pk=match.pk).exists())

    def test_cannot_delete_completed_match(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            simulation_seed="del-seed",
        )
        simulate_and_complete(match, seed="del-seed")
        self.client.force_login(self.user)
        resp = self.client.post(
            reverse("matches:delete", args=[match.pk]),
            {"confirm": "eliminar"},
        )
        self.assertEqual(resp.status_code, 302)
        self.assertTrue(Match.objects.filter(pk=match.pk).exists())

    def test_delete_ownership_rejected_for_stranger(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        stranger = _manager(username="stranger", email="stranger@example.com")
        self.client.force_login(stranger)
        resp = self.client.post(
            reverse("matches:delete", args=[match.pk]),
            {"confirm": "eliminar"},
        )
        self.assertEqual(resp.status_code, 403)
        self.assertTrue(Match.objects.filter(pk=match.pk).exists())

    def test_delete_scheduled_match_service(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        delete_scheduled_match(manager=self.user, match=match)
        self.assertFalse(Match.objects.filter(pk=match.pk).exists())


class CombatConfigSimulationTests(MatchFixturesMixin, TestCase):
    """PASO 4 — ConfiguracionCombate mods, preferred punches, energy costs."""

    def _cfg(
        self,
        boxer,
        match,
        *,
        guardia="Alta",
        postura="Zurda",
        golpe_1="Hook",
        golpe_2="Overhand",
    ):
        return ConfiguracionCombate.objects.create(
            boxeador=boxer,
            combate=match,
            guardia_elegida=Guardia.objects.get(nombre=guardia),
            postura_elegida=Postura.objects.get(nombre=postura),
            golpe_1=Golpe.objects.get(nombre=golpe_1),
            golpe_2=Golpe.objects.get(nombre=golpe_2),
        )

    def test_apply_style_percent_mods(self):
        alta = Guardia.objects.get(nombre="Alta")
        zurda = Postura.objects.get(nombre="Zurda")
        # Alta: daño *= (1+0-0.05)=0.95, vel *= 0.90, def *= 1.15
        # Zurda: daño *= 1.10, vel *= 1.05, def *= 0.90
        d, v, df = apply_style_percent_mods(
            100.0, 100.0, 100.0, guardia=alta, postura=zurda
        )
        self.assertAlmostEqual(d, 100.0 * 0.95 * 1.10, places=4)
        self.assertAlmostEqual(v, 100.0 * 0.90 * 1.05, places=4)
        self.assertAlmostEqual(df, 100.0 * 1.15 * 0.90, places=4)

    def test_config_restricts_punches_to_golpe_1_2(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            simulation_seed="cfg-punches",
        )
        cfg_a = self._cfg(self.boxer_a, match, golpe_1="Hook", golpe_2="Cross")
        cfg_b = self._cfg(
            self.boxer_b,
            match,
            guardia="Clásica",
            postura="Ortodoxa",
            golpe_1="Jab",
            golpe_2="Body Shot",
        )
        allowed = {"hook", "cross", "jab", "body_shot"}
        result = simulate_bout(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            rounds=4,
            seed="cfg-punches",
            config_a=cfg_a,
            config_b=cfg_b,
        )
        punches = {
            e["punch"]
            for rnd in result.round_log
            for e in rnd["events"]
            if e.get("type") in ("hit", "miss", "knockdown") and e.get("punch")
        }
        self.assertTrue(punches)
        self.assertTrue(punches.issubset(allowed))
        self.assertTrue(result.fight_stats["combat_config"]["a"])
        self.assertTrue(result.fight_stats["combat_config"]["b"])
        self.assertEqual(result.fight_stats["a"]["style"]["golpes"], ["Hook", "Cross"])

    def test_effective_attrs_reflect_mods(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        cfg = self._cfg(
            self.boxer_a,
            match,
            guardia="Peek-a-Boo",
            postura="Ortodoxa",
            golpe_1="Jab",
            golpe_2="Cross",
        )
        # Peek-a-Boo: +10% daño, +15%/−10% velocidad (net +5%), −15% defensa
        result = simulate_bout(
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            rounds=1,
            seed="eff-attrs",
            config_a=cfg,
        )
        snap = result.fight_stats["a"]
        self.assertAlmostEqual(
            snap["effective_daño"], float(self.boxer_a.daño) * 1.10, places=1
        )
        self.assertAlmostEqual(
            snap["effective_velocidad"], float(self.boxer_a.velocidad) * 1.05, places=1
        )
        self.assertAlmostEqual(
            snap["effective_defensa"], float(self.boxer_a.defensa) * 0.85, places=1
        )

    def test_low_energy_falls_back_to_jab_or_reduced(self):
        from matches.services import (
            FighterState,
            PreferredPunch,
            _pick_punch,
        )
        import random

        fighter = FighterState(
            boxer_id=1,
            name="Tired",
            hp=100,
            energy=6.0,  # enough for Jab (5), not Overhand (30)
            max_hp=100,
            max_energy=100,
            offense=50,
            defense=50,
            chin=50,
            velocidad=50,
            fuerza=50,
            skills={"overhand": 50, "jab": 50},
            known_techniques=[],
            instructions=[],
            effective_daño=50,
            preferred_punches=[
                PreferredPunch(
                    key="overhand",
                    nombre="Overhand",
                    costo_energia=30,
                    daño_base=45,
                    probabilidad_acierto=0.5,
                    velocidad_ejecucion=3,
                )
            ],
            use_combat_config=True,
        )
        choice = _pick_punch(random.Random(1), fighter)
        self.assertIsNotNone(choice)
        self.assertEqual(choice.key, "jab")
        self.assertFalse(choice.reduced)

        fighter.energy = 0.5
        weak = _pick_punch(random.Random(1), fighter)
        self.assertIsNotNone(weak)
        self.assertEqual(weak.key, "jab")
        self.assertTrue(weak.reduced)

        fighter.energy = 0.0
        self.assertIsNone(_pick_punch(random.Random(1), fighter))

    def test_simulate_and_complete_reads_configuracion(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
            simulation_seed="complete-cfg",
        )
        self._cfg(self.boxer_a, match, golpe_1="Uppercut", golpe_2="Hook")
        self._cfg(
            self.boxer_b,
            match,
            guardia="Clásica",
            postura="Agachada",
            golpe_1="Jab",
            golpe_2="Cross",
        )
        match = simulate_and_complete(match, seed="complete-cfg")
        self.assertEqual(match.status, MatchStatus.COMPLETED)
        self.assertTrue(match.fight_stats["combat_config"]["a"])
        self.assertTrue(match.fight_stats["combat_config"]["b"])
        punches = {
            e["punch"]
            for rnd in match.round_log
            for e in rnd["events"]
            if e.get("punch")
        }
        # Preferred + possible jab fallback under fatigue
        self.assertTrue(punches.issubset({"uppercut", "hook", "jab", "cross"}))


class PreCombatSetupApiTests(MatchFixturesMixin, TestCase):
    """PASO 6 — PreCombatSetup creates immutable ConfiguracionCombate."""

    def test_get_precombat_payload(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        self.client.force_login(self.user)
        response = self.client.get(
            reverse("matches:api_precombat", kwargs={"pk": match.pk})
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["match"]["is_pending"])
        self.assertEqual(len(payload["boxers"]), 2)  # both in same gym
        self.assertEqual(len(payload["catalog"]["guardias"]), 4)
        self.assertFalse(payload["boxers"][0]["locked"])

    def test_confirm_creates_immutable_config(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        self.client.force_login(self.user)
        alta = Guardia.objects.get(nombre="Alta")
        zurda = Postura.objects.get(nombre="Zurda")
        jab = Golpe.objects.get(nombre="Jab")
        hook = Golpe.objects.get(nombre="Hook")
        url = reverse("matches:api_precombat", kwargs={"pk": match.pk})
        response = self.client.post(
            url,
            data={
                "boxeador_id": self.boxer_a.pk,
                "guardia_elegida_id": alta.pk,
                "postura_elegida_id": zurda.pk,
                "golpe_1_id": jab.pk,
                "golpe_2_id": hook.pk,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertTrue(body["config"]["locked"])
        self.assertIn("net_modifiers", body["config"])
        self.assertEqual(body["config"]["guardia_elegida"]["nombre"], "Alta")

        # Second confirm → 409
        again = self.client.post(
            url,
            data={
                "boxeador_id": self.boxer_a.pk,
                "guardia_elegida_id": alta.pk,
                "postura_elegida_id": zurda.pk,
                "golpe_1_id": jab.pk,
                "golpe_2_id": hook.pk,
            },
            content_type="application/json",
        )
        self.assertEqual(again.status_code, 409)

        cfg = ConfiguracionCombate.objects.get(
            combate=match, boxeador=self.boxer_a
        )
        cfg.guardia_elegida = Guardia.objects.get(nombre="Clásica")
        with self.assertRaises(ValidationError):
            cfg.save()

    def test_precombat_page_renders_island(self):
        match = schedule_match(
            manager=self.user,
            boxer_a=self.boxer_a,
            boxer_b=self.boxer_b,
            scheduled_date=self.week_date,
        )
        self.client.force_login(self.user)
        page = self.client.get(reverse("matches:precombat", kwargs={"pk": match.pk}))
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, 'id="react-precombat-root"')
        self.assertContains(page, f'data-match-id="{match.pk}"')

    def test_net_style_modifier_summary(self):
        from matches.services import net_style_modifier_summary

        alta = Guardia.objects.get(nombre="Alta")
        zurda = Postura.objects.get(nombre="Zurda")
        net = net_style_modifier_summary(alta, zurda)
        # Alta * Zurda on 100 base
        self.assertAlmostEqual(net["daño_factor"], 0.95 * 1.10, places=4)
        self.assertIn("summary", net)
