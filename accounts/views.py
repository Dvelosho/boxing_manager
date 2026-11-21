"""Manager-facing views: home, dashboard, terms."""

import os

from django.contrib.auth.decorators import login_required
from django.db.models import Count, Q, Sum
from django.shortcuts import redirect, render

from boxers.models import Boxer
from economy.models import CURRENCY_NAME
from economy.services import economy_summary_for_manager
from gyms.models import Gym
from matches.services import upcoming_for_manager


def home(request):
    """Landing: point visitors to login/register or the dashboard."""
    return render(request, "home.html")


def terms(request):
    """Simple terms & conditions page linked from registration."""
    return render(request, "terms.html")


@login_required
def dashboard(request):
    """
    Manager dashboard: gym summary, active boxers, resources, upcoming matches.
    Managers with no gym are redirected into the create-gym flow.
    """
    user = request.user
    if not Gym.objects.filter(manager=user).exists():
        return redirect("gyms:create")

    gyms = (
        Gym.objects.filter(manager=user)
        .annotate(
            annotated_active_boxers=Count("boxers", filter=Q(boxers__activo=True)),
            annotated_boxers=Count("boxers"),
        )
        .order_by("nombre")
    )
    gym_summary = gyms.aggregate(
        gym_count=Count("id"),
        total_resources=Sum("recursos"),
    )
    active_boxers = (
        Boxer.objects.filter(gym__manager=user, activo=True)
        .select_related("gym")
        .order_by("nombre")
        .only("id", "nombre", "apodo", "gym_id", "gym__nombre", "popularidad")
    )
    upcoming_matches = upcoming_for_manager(user, limit=8)
    economy = economy_summary_for_manager(user)

    # Load React island from Vite HMR when VITE_DEV=1 (see frontend/README).
    vite_dev = os.environ.get("VITE_DEV", "").lower() in {"1", "true", "yes"}

    return render(
        request,
        "dashboard/dashboard.html",
        {
            "gyms": gyms,
            "gym_count": gym_summary["gym_count"] or 0,
            "total_resources": gym_summary["total_resources"] or 0,
            "active_boxers": active_boxers,
            "upcoming_matches": upcoming_matches,
            "currency_name": CURRENCY_NAME,
            "economy": economy,
            "vite_dev": vite_dev,
        },
    )
