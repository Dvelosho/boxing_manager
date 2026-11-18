"""Gym create / detail / stub action views for managers."""

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Count, Q
from django.http import HttpRequest, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_http_methods, require_POST

from .forms import GymCreateForm
from .models import UPGRADE_CATALOG, Gym
from .services import create_starter_gym


def _owned_gym_qs(user):
    return Gym.objects.filter(manager=user).annotate(
        annotated_active_boxers=Count("boxers", filter=Q(boxers__activo=True)),
        annotated_boxers=Count("boxers"),
    )


@login_required
@require_http_methods(["GET", "POST"])
def gym_create(request: HttpRequest) -> HttpResponse:
    """Guide managers into creating their first (or another) gym."""
    is_first = not Gym.objects.filter(manager=request.user).exists()
    form = GymCreateForm(request.POST or None, request.FILES or None)
    if request.method == "POST" and form.is_valid():
        gym = create_starter_gym(
            manager=request.user,
            nombre=form.cleaned_data["nombre"],
            ubicacion=form.cleaned_data["ubicacion"],
            descripcion=form.cleaned_data.get("descripcion") or "",
            logo=form.cleaned_data.get("logo"),
        )
        messages.success(
            request,
            f"Gimnasio «{gym.nombre}» creado. Capacidad inicial: {gym.capacidad_maxima} boxers.",
        )
        return redirect("gyms:detail", pk=gym.pk)

    return render(
        request,
        "gyms/gym_create.html",
        {
            "form": form,
            "is_first": is_first,
        },
    )


@login_required
def gym_detail(request: HttpRequest, pk: int) -> HttpResponse:
    """Main gym page: info, boxers, facilities, staff, stub actions."""
    gym = get_object_or_404(
        _owned_gym_qs(request.user).prefetch_related("facilities", "boxers"),
        pk=pk,
    )
    boxers = list(gym.boxers.all())
    facilities = [f for f in gym.facilities.all() if f.activa]
    return render(
        request,
        "gyms/gym_detail.html",
        {
            "gym": gym,
            "boxers": boxers,
            "facilities": facilities,
            "upgrades": UPGRADE_CATALOG,
        },
    )


@login_required
@require_POST
def gym_train(request: HttpRequest, pk: int) -> HttpResponse:
    """Stub train action — economy / training loop comes later."""
    gym = get_object_or_404(Gym, pk=pk, manager=request.user)
    messages.info(
        request,
        f"Entrenamiento en «{gym.nombre}» — próximamente (calidad actual: {gym.calidad_entrenamiento}).",
    )
    return redirect("gyms:detail", pk=gym.pk)


@login_required
@require_POST
def gym_buy_upgrade(request: HttpRequest, pk: int) -> HttpResponse:
    """Stub shop CTA — structure ready for real purchases later."""
    gym = get_object_or_404(Gym, pk=pk, manager=request.user)
    code = (request.POST.get("upgrade_code") or "").strip()
    upgrade = next((u for u in UPGRADE_CATALOG if u["code"] == code), None)
    if upgrade is None:
        messages.error(request, "Mejora no reconocida.")
    elif upgrade.get("coming_soon", True):
        messages.warning(
            request,
            f"«{upgrade['nombre']}» — tienda en preparación. Pronto podrás ampliar capacidad y calidad.",
        )
    else:
        # Real purchase path reserved for the economy shop.
        messages.info(request, f"Compra de «{upgrade['nombre']}» aún no disponible.")
    return redirect("gyms:detail", pk=gym.pk)


@login_required
def gym_gate(request: HttpRequest) -> HttpResponse:
    """
    Post-login landing helper: first gym creation or dashboard.

    Used as LOGIN_REDIRECT so managers without a gym are guided into 3.1.
    """
    has_gym = Gym.objects.filter(manager=request.user).exists()
    if not has_gym:
        return redirect("gyms:create")
    return redirect("accounts:dashboard")
