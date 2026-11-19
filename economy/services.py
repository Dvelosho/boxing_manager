"""
Chauch ledger, monthly settlement, fight/prize stubs, and sponsorship flows.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from boxers.models import Boxer
from gyms.models import Gym

from .models import (
    BOXER_BASE_SALARY,
    CURRENCY_NAME,
    DEFAULT_EVENT_PRIZE,
    DEFAULT_FIGHT_WIN_PRIZE,
    EQUIPMENT_STUB_COST,
    FACILITY_MAINTENANCE,
    GYM_BASE_MAINTENANCE,
    POPULARITY_MAX,
    POPULARITY_MIN,
    SPONSOR_TIER_CONFIG,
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


def clamp_popularity(value: int) -> int:
    return max(POPULARITY_MIN, min(POPULARITY_MAX, int(value)))


def format_chauch(amount: Decimal | int | float | str) -> str:
    value = Decimal(amount).quantize(Decimal("0.01"))
    return f"{value} {CURRENCY_NAME}"


# ---------------------------------------------------------------------------
# Ledger primitives
# ---------------------------------------------------------------------------


@transaction.atomic
def post_ledger(
    *,
    manager,
    amount: Decimal,
    kind: str,
    description: str,
    gym: Gym | None = None,
    boxer: Boxer | None = None,
    reference: str = "",
    period_year: int | None = None,
    period_month: int | None = None,
    apply_balance: bool = True,
) -> LedgerEntry:
    """
    Append a ledger line and optionally adjust the manager Chauch balance.

    ``reference`` must be unique when non-empty (idempotent retries).
    """
    amount = Decimal(amount).quantize(Decimal("0.01"))
    if reference:
        existing = LedgerEntry.objects.filter(reference=reference).first()
        if existing is not None:
            return existing

    entry = LedgerEntry.objects.create(
        manager=manager,
        gym=gym,
        boxer=boxer,
        kind=kind,
        amount=amount,
        description=description,
        reference=reference or "",
        period_year=period_year,
        period_month=period_month,
    )
    if apply_balance:
        # select_for_update on the manager row (avoid type(request.user) → SimpleLazyObject)
        User = get_user_model()
        locked = User.objects.select_for_update().get(pk=manager.pk)
        locked.balance = (Decimal(locked.balance) + amount).quantize(Decimal("0.01"))
        locked.save(update_fields=["balance"])
        manager.balance = locked.balance
    return entry


@transaction.atomic
def ensure_starter_chauch(manager) -> LedgerEntry | None:
    """Grant starter Chauch once when the manager has never been funded."""
    already = LedgerEntry.objects.filter(
        manager=manager, kind=TransactionKind.STARTER
    ).exists()
    if already:
        return None
    if Decimal(manager.balance) > 0:
        # Already has funds (admin/manual); record a zero-impact marker only if needed.
        return None
    return post_ledger(
        manager=manager,
        amount=STARTER_MANAGER_CHAUCH,
        kind=TransactionKind.STARTER,
        description=f"Capital inicial del manager ({STARTER_MANAGER_CHAUCH} {CURRENCY_NAME})",
        reference=f"starter:manager:{manager.pk}",
    )


# ---------------------------------------------------------------------------
# Income stubs (fight wins / prizes) — hooks for the matches app
# ---------------------------------------------------------------------------


def credit_fight_win(
    *,
    manager,
    gym: Gym,
    boxer: Boxer | None = None,
    amount: Decimal | None = None,
    match_ref: str = "",
    description: str = "",
) -> LedgerEntry:
    """Stub income for a fight win. Call from matches when fights exist."""
    payout = Decimal(amount if amount is not None else DEFAULT_FIGHT_WIN_PRIZE)
    ref = match_ref or f"fight_win:{gym.pk}:{timezone.now().timestamp()}"
    return post_ledger(
        manager=manager,
        gym=gym,
        boxer=boxer,
        amount=payout,
        kind=TransactionKind.FIGHT_WIN,
        description=description or f"Victoria de combate (+{payout} {CURRENCY_NAME})",
        reference=ref,
    )


def credit_prize(
    *,
    manager,
    gym: Gym | None = None,
    amount: Decimal | None = None,
    prize_ref: str = "",
    description: str = "",
) -> LedgerEntry:
    """Stub income for tournament/event prizes."""
    payout = Decimal(amount if amount is not None else DEFAULT_EVENT_PRIZE)
    ref = prize_ref or f"prize:{manager.pk}:{timezone.now().timestamp()}"
    return post_ledger(
        manager=manager,
        gym=gym,
        amount=payout,
        kind=TransactionKind.PRIZE,
        description=description or f"Premio (+{payout} {CURRENCY_NAME})",
        reference=ref,
    )


def record_equipment_expense(
    *,
    manager,
    gym: Gym,
    amount: Decimal,
    description: str = "",
    reference: str = "",
) -> LedgerEntry:
    """Expense hook for equipment purchases (shop later)."""
    cost = abs(Decimal(amount)).quantize(Decimal("0.01"))
    return post_ledger(
        manager=manager,
        gym=gym,
        amount=-cost,
        kind=TransactionKind.EQUIPMENT,
        description=description or f"Equipamiento (−{cost} {CURRENCY_NAME})",
        reference=reference,
    )


# ---------------------------------------------------------------------------
# Expense estimators (used by monthly settle)
# ---------------------------------------------------------------------------


def estimate_salaries(gym: Gym) -> list[tuple[Boxer, Decimal]]:
    rows: list[tuple[Boxer, Decimal]] = []
    for boxer in gym.boxers.filter(activo=True):
        # Popular boxers cost more to keep.
        bump = Decimal(boxer.popularidad) * Decimal("2.00")
        salary = (BOXER_BASE_SALARY + bump).quantize(Decimal("0.01"))
        rows.append((boxer, salary))
    return rows


def estimate_maintenance(gym: Gym) -> Decimal:
    facilities = gym.facilities.filter(activa=True).count()
    amount = (
        GYM_BASE_MAINTENANCE
        + Decimal(gym.nivel) * Decimal("20.00")
        + Decimal(facilities) * FACILITY_MAINTENANCE
    )
    return amount.quantize(Decimal("0.01"))


def estimate_equipment_stub(gym: Gym) -> Decimal:
    """Flat stub maintenance for gear until the equipment shop exists."""
    if gym.boxers.filter(activo=True).exists():
        return EQUIPMENT_STUB_COST
    return Decimal("0.00")


def sponsorship_income_for_period(gym: Gym, *, when=None) -> list[SponsorshipContract]:
    when = when or timezone.now()
    return list(
        SponsorshipContract.objects.filter(
            gym=gym,
            status=ContractStatus.ACTIVE,
            started_at__lte=when,
            ends_at__gt=when,
        ).select_related("sponsor", "boxer")
    )


# ---------------------------------------------------------------------------
# Monthly settlement
# ---------------------------------------------------------------------------


@dataclass
class SettlementResult:
    settlements: int = 0
    skipped: int = 0
    total_net: Decimal = Decimal("0.00")
    details: list[str] = field(default_factory=list)


def _period_for(when: date | None = None) -> tuple[int, int]:
    when = when or timezone.localdate()
    return when.year, when.month


@transaction.atomic
def settle_gym_month(
    gym: Gym,
    *,
    year: int | None = None,
    month: int | None = None,
    force: bool = False,
) -> MonthlySettlement | None:
    """
    Run income/expense settlement for one gym in a calendar month.

    Idempotent via ``MonthlySettlement`` unique (gym, year, month).
    """
    if year is None or month is None:
        year, month = _period_for()

    existing = MonthlySettlement.objects.filter(
        gym=gym, year=year, month=month
    ).first()
    if existing is not None and not force:
        return None

    manager = gym.manager
    notes: list[str] = []
    income = Decimal("0.00")
    expense = Decimal("0.00")
    prefix = f"settle:{year}-{month:02d}:gym:{gym.pk}"

    # --- Sponsorship income ---
    for contract in sponsorship_income_for_period(gym):
        amount = Decimal(contract.monthly_chauch)
        post_ledger(
            manager=manager,
            gym=gym,
            boxer=contract.boxer,
            amount=amount,
            kind=TransactionKind.SPONSORSHIP,
            description=(
                f"Patrocinio {contract.sponsor.nombre} "
                f"(+{amount} {CURRENCY_NAME})"
            ),
            reference=f"{prefix}:sponsor:{contract.pk}",
            period_year=year,
            period_month=month,
        )
        income += amount
        notes.append(f"+sponsor {contract.sponsor.nombre}: {amount}")

    # --- Salaries ---
    for boxer, salary in estimate_salaries(gym):
        post_ledger(
            manager=manager,
            gym=gym,
            boxer=boxer,
            amount=-salary,
            kind=TransactionKind.SALARY,
            description=f"Salario de {boxer.nombre} (−{salary} {CURRENCY_NAME})",
            reference=f"{prefix}:salary:boxer:{boxer.pk}",
            period_year=year,
            period_month=month,
        )
        expense += salary
        notes.append(f"-salary {boxer.nombre}: {salary}")

    # --- Maintenance ---
    maintenance = estimate_maintenance(gym)
    if maintenance > 0:
        post_ledger(
            manager=manager,
            gym=gym,
            amount=-maintenance,
            kind=TransactionKind.MAINTENANCE,
            description=f"Mantenimiento del gym (−{maintenance} {CURRENCY_NAME})",
            reference=f"{prefix}:maintenance",
            period_year=year,
            period_month=month,
        )
        expense += maintenance
        notes.append(f"-maintenance: {maintenance}")

    # --- Equipment stub ---
    equipment = estimate_equipment_stub(gym)
    if equipment > 0:
        post_ledger(
            manager=manager,
            gym=gym,
            amount=-equipment,
            kind=TransactionKind.EQUIPMENT,
            description=(
                f"Equipamiento (stub mensual) (−{equipment} {CURRENCY_NAME})"
            ),
            reference=f"{prefix}:equipment",
            period_year=year,
            period_month=month,
        )
        expense += equipment
        notes.append(f"-equipment stub: {equipment}")

    net = (income - expense).quantize(Decimal("0.01"))

    if existing is not None and force:
        existing.total_income = income
        existing.total_expense = expense
        existing.net = net
        existing.notes = "\n".join(notes)
        existing.save()
        return existing

    return MonthlySettlement.objects.create(
        manager=manager,
        gym=gym,
        year=year,
        month=month,
        total_income=income,
        total_expense=expense,
        net=net,
        notes="\n".join(notes),
    )


def settle_monthly_economy(
    *,
    year: int | None = None,
    month: int | None = None,
    manager_id: int | None = None,
    gym_id: int | None = None,
    force: bool = False,
    generate_offers: bool = True,
) -> SettlementResult:
    """
    Settle all (or filtered) gyms for a calendar month.

    Also refreshes expired contracts and optionally generates new sponsor offers.
    """
    if year is None or month is None:
        year, month = _period_for()

    expire_contracts()
    expire_offers()

    qs = Gym.objects.select_related("manager").prefetch_related(
        "boxers", "facilities"
    )
    if manager_id is not None:
        qs = qs.filter(manager_id=manager_id)
    if gym_id is not None:
        qs = qs.filter(pk=gym_id)

    result = SettlementResult()
    for gym in qs.order_by("id"):
        if generate_offers:
            created = generate_sponsor_offers(gym)
            if created:
                result.details.append(
                    f"gym {gym.pk}: {len(created)} new sponsor offer(s)"
                )
        settlement = settle_gym_month(
            gym, year=year, month=month, force=force
        )
        if settlement is None:
            result.skipped += 1
            result.details.append(
                f"gym {gym.pk} ({gym.nombre}): already settled {year}-{month:02d}"
            )
            continue
        result.settlements += 1
        result.total_net += settlement.net
        result.details.append(
            f"gym {gym.pk} ({gym.nombre}): income={settlement.total_income} "
            f"expense={settlement.total_expense} net={settlement.net}"
        )
    result.total_net = result.total_net.quantize(Decimal("0.01"))
    return result


# ---------------------------------------------------------------------------
# Sponsors
# ---------------------------------------------------------------------------


def seed_default_sponsors() -> list[Sponsor]:
    """Ensure the tier catalog exists (idempotent)."""
    created: list[Sponsor] = []
    for tier, cfg in SPONSOR_TIER_CONFIG.items():
        sponsor, was_created = Sponsor.objects.get_or_create(
            nombre=cfg["brand"],
            tier=tier,
            defaults={
                "descripcion": f"Patrocinio {tier.label} en {CURRENCY_NAME}.",
                "monthly_chauch": cfg["monthly_chauch"],
                "reputation_bonus": cfg["reputation_bonus"],
                "min_gym_popularity": cfg["min_popularity"],
                "min_boxer_popularity": 0,
                "duration_days": cfg["duration_days"],
                "activo": True,
            },
        )
        if was_created:
            created.append(sponsor)
    return created


def gym_effective_popularity(gym: Gym) -> int:
    """Gym popularity plus a boost from the best active boxer."""
    base = int(getattr(gym, "popularidad", 0) or 0)
    top = (
        gym.boxers.filter(activo=True)
        .order_by("-popularidad")
        .values_list("popularidad", flat=True)
        .first()
    )
    boost = int(top or 0) // 4
    return clamp_popularity(base + boost)


def eligible_sponsors_for_gym(gym: Gym) -> list[Sponsor]:
    seed_default_sponsors()
    score = gym_effective_popularity(gym)
    active_sponsor_ids = set(
        SponsorshipContract.objects.filter(
            gym=gym,
            status=ContractStatus.ACTIVE,
            ends_at__gt=timezone.now(),
        ).values_list("sponsor_id", flat=True)
    )
    pending_sponsor_ids = set(
        SponsorOffer.objects.filter(
            gym=gym,
            status=OfferStatus.PENDING,
            expires_at__gt=timezone.now(),
        ).values_list("sponsor_id", flat=True)
    )
    out: list[Sponsor] = []
    for sponsor in Sponsor.objects.filter(activo=True).order_by("monthly_chauch"):
        if sponsor.pk in active_sponsor_ids or sponsor.pk in pending_sponsor_ids:
            continue
        if score < sponsor.min_gym_popularity:
            continue
        if sponsor.min_boxer_popularity > 0:
            has_boxer = gym.boxers.filter(
                activo=True,
                popularidad__gte=sponsor.min_boxer_popularity,
            ).exists()
            if not has_boxer:
                continue
        out.append(sponsor)
    return out


@transaction.atomic
def generate_sponsor_offers(
    gym: Gym,
    *,
    offer_ttl_days: int = 14,
    limit: int = 2,
) -> list[SponsorOffer]:
    """Create pending offers for eligible sponsors (performance/popularity gated)."""
    eligible = eligible_sponsors_for_gym(gym)[:limit]
    now = timezone.now()
    created: list[SponsorOffer] = []
    for sponsor in eligible:
        boxer = None
        if sponsor.min_boxer_popularity > 0:
            boxer = (
                gym.boxers.filter(
                    activo=True,
                    popularidad__gte=sponsor.min_boxer_popularity,
                )
                .order_by("-popularidad")
                .first()
            )
        offer = SponsorOffer.objects.create(
            gym=gym,
            sponsor=sponsor,
            boxer=boxer,
            status=OfferStatus.PENDING,
            monthly_chauch=sponsor.monthly_chauch,
            reputation_bonus=sponsor.reputation_bonus,
            duration_days=sponsor.duration_days,
            expires_at=now + timedelta(days=offer_ttl_days),
        )
        created.append(offer)
    return created


def expire_offers(*, now=None) -> int:
    now = now or timezone.now()
    return SponsorOffer.objects.filter(
        status=OfferStatus.PENDING, expires_at__lte=now
    ).update(status=OfferStatus.EXPIRED)


def expire_contracts(*, now=None) -> int:
    now = now or timezone.now()
    return SponsorshipContract.objects.filter(
        status=ContractStatus.ACTIVE, ends_at__lte=now
    ).update(status=ContractStatus.EXPIRED)


@transaction.atomic
def accept_offer(offer: SponsorOffer) -> SponsorshipContract:
    if offer.status != OfferStatus.PENDING:
        raise ValueError("La oferta ya no está pendiente.")
    if offer.expires_at <= timezone.now():
        offer.status = OfferStatus.EXPIRED
        offer.responded_at = timezone.now()
        offer.save(update_fields=["status", "responded_at"])
        raise ValueError("La oferta ha expirado.")

    now = timezone.now()
    offer.status = OfferStatus.ACCEPTED
    offer.responded_at = now
    offer.save(update_fields=["status", "responded_at"])

    contract = SponsorshipContract.objects.create(
        gym=offer.gym,
        sponsor=offer.sponsor,
        offer=offer,
        boxer=offer.boxer,
        status=ContractStatus.ACTIVE,
        monthly_chauch=offer.monthly_chauch,
        reputation_bonus=offer.reputation_bonus,
        started_at=now,
        ends_at=now + timedelta(days=offer.duration_days),
    )

    # Immediate reputation bump for accepting.
    gym = offer.gym
    gym.popularidad = clamp_popularity(
        int(gym.popularidad) + int(offer.reputation_bonus)
    )
    gym.save(update_fields=["popularidad"])
    if offer.boxer_id:
        boxer = offer.boxer
        boxer.popularidad = clamp_popularity(
            int(boxer.popularidad) + max(1, int(offer.reputation_bonus) // 2)
        )
        boxer.save(update_fields=["popularidad"])

    return contract


@transaction.atomic
def decline_offer(offer: SponsorOffer) -> SponsorOffer:
    if offer.status != OfferStatus.PENDING:
        raise ValueError("La oferta ya no está pendiente.")
    offer.status = OfferStatus.DECLINED
    offer.responded_at = timezone.now()
    offer.save(update_fields=["status", "responded_at"])
    return offer


# ---------------------------------------------------------------------------
# Summaries for UI
# ---------------------------------------------------------------------------


def economy_summary_for_manager(manager) -> dict:
    expire_contracts()
    expire_offers()

    gyms = list(Gym.objects.filter(manager=manager).order_by("nombre"))
    entries = LedgerEntry.objects.filter(manager=manager)
    agg = entries.aggregate(total=Sum("amount"))
    recent = list(entries.select_related("gym")[:12])
    pending_offers = list(
        SponsorOffer.objects.filter(
            gym__manager=manager,
            status=OfferStatus.PENDING,
            expires_at__gt=timezone.now(),
        )
        .select_related("sponsor", "gym", "boxer")
        .order_by("-offered_at")
    )
    active_contracts = list(
        SponsorshipContract.objects.filter(
            gym__manager=manager,
            status=ContractStatus.ACTIVE,
            ends_at__gt=timezone.now(),
        )
        .select_related("sponsor", "gym", "boxer")
        .order_by("-started_at")
    )
    settlements = list(
        MonthlySettlement.objects.filter(manager=manager)
        .select_related("gym")
        .order_by("-year", "-month")[:6]
    )
    return {
        "currency_name": CURRENCY_NAME,
        "balance": Decimal(manager.balance),
        "ledger_net": agg["total"] or Decimal("0.00"),
        "recent_entries": recent,
        "pending_offers": pending_offers,
        "active_contracts": active_contracts,
        "settlements": settlements,
        "gyms": gyms,
        "pending_offer_count": len(pending_offers),
        "active_contract_count": len(active_contracts),
    }


def economy_summary_for_gym(gym: Gym) -> dict:
    expire_contracts()
    expire_offers()
    entries = LedgerEntry.objects.filter(gym=gym)
    agg = entries.aggregate(total=Sum("amount"))
    return {
        "currency_name": CURRENCY_NAME,
        "popularidad": gym.popularidad,
        "effective_popularity": gym_effective_popularity(gym),
        "ledger_net": agg["total"] or Decimal("0.00"),
        "recent_entries": list(entries.select_related("boxer")[:8]),
        "pending_offers": list(
            gym.sponsor_offers.filter(
                status=OfferStatus.PENDING, expires_at__gt=timezone.now()
            ).select_related("sponsor", "boxer")
        ),
        "active_contracts": list(
            gym.sponsorship_contracts.filter(
                status=ContractStatus.ACTIVE, ends_at__gt=timezone.now()
            ).select_related("sponsor", "boxer")
        ),
        "salary_estimate": sum((s for _, s in estimate_salaries(gym)), Decimal("0")),
        "maintenance_estimate": estimate_maintenance(gym),
        "equipment_estimate": estimate_equipment_stub(gym),
        "sponsor_income_estimate": sum(
            (c.monthly_chauch for c in sponsorship_income_for_period(gym)),
            Decimal("0"),
        ),
    }
