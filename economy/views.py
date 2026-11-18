"""Manager-facing economy / sponsorship views."""

from __future__ import annotations

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import HttpRequest, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from gyms.models import Gym

from .models import CURRENCY_NAME, SponsorOffer
from .services import (
    accept_offer,
    decline_offer,
    economy_summary_for_gym,
    economy_summary_for_manager,
    generate_sponsor_offers,
)


@login_required
def economy_dashboard(request: HttpRequest) -> HttpResponse:
    """Offers, active contracts, and Chauch ledger summary."""
    if not Gym.objects.filter(manager=request.user).exists():
        return redirect("gyms:create")

    summary = economy_summary_for_manager(request.user)
    return render(
        request,
        "economy/dashboard.html",
        {
            "summary": summary,
            "currency_name": CURRENCY_NAME,
        },
    )


@login_required
def gym_economy(request: HttpRequest, gym_id: int) -> HttpResponse:
    gym = get_object_or_404(Gym, pk=gym_id, manager=request.user)
    summary = economy_summary_for_gym(gym)
    return render(
        request,
        "economy/gym_economy.html",
        {
            "gym": gym,
            "summary": summary,
            "currency_name": CURRENCY_NAME,
        },
    )


@login_required
@require_POST
def offer_accept(request: HttpRequest, offer_id: int) -> HttpResponse:
    offer = get_object_or_404(
        SponsorOffer.objects.select_related("gym", "sponsor"),
        pk=offer_id,
        gym__manager=request.user,
    )
    try:
        contract = accept_offer(offer)
    except ValueError as exc:
        messages.error(request, str(exc))
    else:
        messages.success(
            request,
            (
                f"Contrato con {contract.sponsor.nombre} activado: "
                f"+{contract.monthly_chauch} {CURRENCY_NAME}/mes hasta "
                f"{contract.ends_at.date()}."
            ),
        )
    next_url = request.POST.get("next") or "economy:dashboard"
    if next_url.startswith("/"):
        return redirect(next_url)
    return redirect("economy:dashboard")


@login_required
@require_POST
def offer_decline(request: HttpRequest, offer_id: int) -> HttpResponse:
    offer = get_object_or_404(
        SponsorOffer.objects.select_related("gym", "sponsor"),
        pk=offer_id,
        gym__manager=request.user,
    )
    try:
        decline_offer(offer)
    except ValueError as exc:
        messages.error(request, str(exc))
    else:
        messages.info(request, f"Oferta de {offer.sponsor.nombre} rechazada.")
    next_url = request.POST.get("next") or "economy:dashboard"
    if next_url.startswith("/"):
        return redirect(next_url)
    return redirect("economy:dashboard")


@login_required
@require_POST
def refresh_offers(request: HttpRequest, gym_id: int) -> HttpResponse:
    """Manual refresh — generate eligible offers for one gym."""
    gym = get_object_or_404(Gym, pk=gym_id, manager=request.user)
    created = generate_sponsor_offers(gym)
    if created:
        messages.success(
            request,
            f"{len(created)} oferta(s) de patrocinio nuevas para «{gym.nombre}».",
        )
    else:
        messages.info(
            request,
            "No hay nuevas ofertas elegibles ahora (popularidad o cupos).",
        )
    return redirect("economy:gym", gym_id=gym.pk)
