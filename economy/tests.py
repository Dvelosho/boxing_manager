"""Tests for Chauch ledger, monthly settlement, and sponsorships."""

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from allauth.account.models import EmailAddress

from boxers.services import create_boxer
from gyms.services import create_starter_gym

from .models import (
    CURRENCY_NAME,
    STARTER_MANAGER_CHAUCH,
    ContractStatus,
    LedgerEntry,
    MonthlySettlement,
    OfferStatus,
    Sponsor,
    SponsorOffer,
    SponsorTier,
    SponsorshipContract,
    TransactionKind,
)
from .services import (
    accept_offer,
    credit_fight_win,
    credit_prize,
    decline_offer,
    generate_sponsor_offers,
    seed_default_sponsors,
    settle_monthly_economy,
)

User = get_user_model()


def _manager(**kwargs):
    defaults = {
        "username": "eco_mgr",
        "email": "eco@example.com",
        "password": "Str0ng-Pass-Word!",
        "display_name": "Eco Manager",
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
    return {
        "jab": 10,
        "cross": 10,
        "hook": 5,
        "uppercut": 5,
        "defensa": 5,
        "movimiento": 5,
    }


class ChauchLedgerTests(TestCase):
    def setUp(self):
        self.user = _manager()
        self.gym = create_starter_gym(
            manager=self.user, nombre="Gym Chauch", ubicacion="Santiago"
        )
        self.boxer = create_boxer(
            gym=self.gym, nombre="Nano", skill_bonuses=_bonuses()
        )

    def test_currency_name_is_chauch(self):
        self.assertEqual(CURRENCY_NAME, "Chauch")

    def test_starter_chauch_granted_once(self):
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, STARTER_MANAGER_CHAUCH)
        starters = LedgerEntry.objects.filter(
            manager=self.user, kind=TransactionKind.STARTER
        )
        self.assertEqual(starters.count(), 1)
        # Second gym must not double-fund.
        create_starter_gym(manager=self.user, nombre="Otro")
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, STARTER_MANAGER_CHAUCH)
        self.assertEqual(starters.count(), 1)

    def test_gym_and_boxer_have_popularity(self):
        self.assertGreaterEqual(self.gym.popularidad, 0)
        self.assertGreaterEqual(self.boxer.popularidad, 0)

    def test_fight_win_and_prize_stubs(self):
        before = self.user.balance
        win = credit_fight_win(
            manager=self.user,
            gym=self.gym,
            boxer=self.boxer,
            match_ref="match:test:1",
        )
        prize = credit_prize(
            manager=self.user,
            gym=self.gym,
            prize_ref="prize:test:1",
        )
        self.user.refresh_from_db()
        self.assertEqual(win.kind, TransactionKind.FIGHT_WIN)
        self.assertEqual(prize.kind, TransactionKind.PRIZE)
        self.assertEqual(self.user.balance, before + win.amount + prize.amount)
        # Idempotent by reference
        credit_fight_win(
            manager=self.user,
            gym=self.gym,
            boxer=self.boxer,
            match_ref="match:test:1",
        )
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, before + win.amount + prize.amount)


class MonthlySettlementTests(TestCase):
    def setUp(self):
        self.user = _manager(username="settle_mgr", email="settle@example.com")
        self.gym = create_starter_gym(manager=self.user, nombre="Settle Gym")
        self.boxer = create_boxer(
            gym=self.gym, nombre="Lucho", skill_bonuses=_bonuses()
        )
        self.boxer.popularidad = 20
        self.boxer.save(update_fields=["popularidad"])

    def test_settle_charges_salaries_and_is_idempotent(self):
        before = self.user.balance
        result = settle_monthly_economy(
            year=2026, month=11, gym_id=self.gym.pk, generate_offers=False
        )
        self.assertEqual(result.settlements, 1)
        self.user.refresh_from_db()
        self.assertLess(self.user.balance, before)
        settlement = MonthlySettlement.objects.get(
            gym=self.gym, year=2026, month=11
        )
        self.assertGreater(settlement.total_expense, 0)
        self.assertTrue(
            LedgerEntry.objects.filter(
                gym=self.gym, kind=TransactionKind.SALARY
            ).exists()
        )
        self.assertTrue(
            LedgerEntry.objects.filter(
                gym=self.gym, kind=TransactionKind.MAINTENANCE
            ).exists()
        )
        self.assertTrue(
            LedgerEntry.objects.filter(
                gym=self.gym, kind=TransactionKind.EQUIPMENT
            ).exists()
        )

        mid = self.user.balance
        again = settle_monthly_economy(
            year=2026, month=11, gym_id=self.gym.pk, generate_offers=False
        )
        self.assertEqual(again.skipped, 1)
        self.user.refresh_from_db()
        self.assertEqual(self.user.balance, mid)

    def test_management_command(self):
        call_command(
            "settle_monthly_economy",
            year=2026,
            month=10,
            gym_id=self.gym.pk,
            no_offers=True,
        )
        self.assertTrue(
            MonthlySettlement.objects.filter(
                gym=self.gym, year=2026, month=10
            ).exists()
        )


class SponsorshipTests(TestCase):
    def setUp(self):
        self.user = _manager(username="sponsor_mgr", email="sponsor@example.com")
        self.gym = create_starter_gym(manager=self.user, nombre="Sponsor Gym")
        self.gym.popularidad = 40
        self.gym.save(update_fields=["popularidad"])
        self.boxer = create_boxer(
            gym=self.gym, nombre="Cami", skill_bonuses=_bonuses()
        )
        seed_default_sponsors()

    def test_offers_gated_by_popularity(self):
        offers = generate_sponsor_offers(self.gym, limit=5)
        self.assertGreaterEqual(len(offers), 1)
        tiers = {o.sponsor.tier for o in offers}
        # Regional (35) reachable; global (85) should not appear yet.
        self.assertNotIn(SponsorTier.GLOBAL, tiers)

        # Accept one
        contract = accept_offer(offers[0])
        self.assertEqual(contract.status, ContractStatus.ACTIVE)
        self.assertTrue(contract.is_active)
        self.gym.refresh_from_db()
        self.assertGreaterEqual(self.gym.popularidad, 40)

        # Decline path
        more = generate_sponsor_offers(self.gym, limit=1)
        if more:
            declined = decline_offer(more[0])
            self.assertEqual(declined.status, OfferStatus.DECLINED)

    def test_settlement_pays_active_sponsorship(self):
        sponsor = Sponsor.objects.filter(tier=SponsorTier.LOCAL).first()
        contract = SponsorshipContract.objects.create(
            gym=self.gym,
            sponsor=sponsor,
            status=ContractStatus.ACTIVE,
            monthly_chauch=sponsor.monthly_chauch,
            reputation_bonus=sponsor.reputation_bonus,
            started_at=timezone.now(),
            ends_at=timezone.now() + timedelta(days=60),
        )
        before = self.user.balance
        settle_monthly_economy(
            year=2026, month=9, gym_id=self.gym.pk, generate_offers=False
        )
        self.user.refresh_from_db()
        income = LedgerEntry.objects.filter(
            gym=self.gym,
            kind=TransactionKind.SPONSORSHIP,
            period_year=2026,
            period_month=9,
        ).first()
        self.assertIsNotNone(income)
        self.assertEqual(income.amount, contract.monthly_chauch)
        # Net may still be negative after salaries, but sponsorship credits applied.
        self.assertNotEqual(self.user.balance, before)


class EconomyUITests(TestCase):
    def setUp(self):
        self.user = _manager(username="ui_mgr", email="ui@example.com")
        self.gym = create_starter_gym(manager=self.user, nombre="UI Gym")
        self.gym.popularidad = 40
        self.gym.save(update_fields=["popularidad"])
        create_boxer(gym=self.gym, nombre="UI Boxer", skill_bonuses=_bonuses())
        self.client.force_login(self.user)

    def test_economy_pages_and_accept_decline(self):
        offers = generate_sponsor_offers(self.gym, limit=2)
        self.assertTrue(offers)

        dash = self.client.get(reverse("economy:dashboard"))
        self.assertEqual(dash.status_code, 200)
        self.assertContains(dash, CURRENCY_NAME)
        self.assertContains(dash, offers[0].sponsor.nombre)

        gym_page = self.client.get(reverse("economy:gym", args=[self.gym.pk]))
        self.assertEqual(gym_page.status_code, 200)
        self.assertContains(gym_page, "Popularidad")

        manager_dash = self.client.get(reverse("accounts:dashboard"))
        self.assertEqual(manager_dash.status_code, 200)
        self.assertContains(manager_dash, CURRENCY_NAME)

        gym_detail = self.client.get(reverse("gyms:detail", args=[self.gym.pk]))
        self.assertEqual(gym_detail.status_code, 200)
        self.assertContains(gym_detail, "Economía")

        accept = self.client.post(
            reverse("economy:offer_accept", args=[offers[0].pk])
        )
        self.assertEqual(accept.status_code, 302)
        offers[0].refresh_from_db()
        self.assertEqual(offers[0].status, OfferStatus.ACCEPTED)

        if len(offers) > 1:
            decline = self.client.post(
                reverse("economy:offer_decline", args=[offers[1].pk])
            )
            self.assertEqual(decline.status_code, 302)
            offers[1].refresh_from_db()
            self.assertEqual(offers[1].status, OfferStatus.DECLINED)
