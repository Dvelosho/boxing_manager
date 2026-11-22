"""
Seed two default NPC boxers as available rivals for match scheduling.

Idempotent: safe to run from migrations, management commands, or tests.
"""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db import transaction

from gyms.models import Gym

from .models import Golpe, Guardia, Postura, WeightCategory
from .services import create_boxer

User = get_user_model()

NPC_MANAGER_USERNAME = "npc_rivals"
NPC_MANAGER_EMAIL = "npc_rivals@juegoboxeo.local"
NPC_GYM_NOMBRE = "Gimnasio Rivales"
NPC_GYM_UBICACION = "Circuito nacional"
NPC_GYM_CAPACITY = 8

# Distinct styles/stats so schedule opponents feel different.
DEFAULT_RIVAL_SPECS: tuple[dict, ...] = (
    {
        "slug": "el_martillo",
        "nombre": "Tomás Ríos",
        "apodo": "El Martillo",
        "categoria_peso": WeightCategory.MEDIO,
        "skill_bonuses": {"fuerza": 16, "agilidad": 6, "vitalidad": 8},
        "postura": "Agachada",
        "guardia": "Peek-a-Boo",
        "golpes": ("Hook", "Uppercut"),
    },
    {
        "slug": "la_cobra",
        "nombre": "Lucía Navarro",
        "apodo": "La Cobra",
        "categoria_peso": WeightCategory.LIGERO,
        "skill_bonuses": {"fuerza": 6, "agilidad": 16, "vitalidad": 8},
        "postura": "Zurda",
        "guardia": "Philly Shell",
        "golpes": ("Jab", "Cross"),
    },
)


def ensure_npc_manager():
    """Return the sentinel manager that owns the NPC rivals gym."""
    user, created = User.objects.get_or_create(
        username=NPC_MANAGER_USERNAME,
        defaults={
            "email": NPC_MANAGER_EMAIL,
            "display_name": "Rivales del circuito",
            "terms_accepted": True,
            "is_active": False,
        },
    )
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
    elif user.email != NPC_MANAGER_EMAIL:
        user.email = NPC_MANAGER_EMAIL
        user.save(update_fields=["email"])
    return user


def ensure_npc_gym(*, manager=None) -> Gym:
    """Return (creating if needed) the gym that hosts default rivals."""
    manager = manager or ensure_npc_manager()
    gym = Gym.objects.filter(manager=manager, nombre=NPC_GYM_NOMBRE).first()
    if gym is None:
        gym = Gym(
            manager=manager,
            nombre=NPC_GYM_NOMBRE,
            ubicacion=NPC_GYM_UBICACION,
            descripcion=(
                "Gimnasio del circuito con rivales por defecto para combates "
                "amistosos y de ranking."
            ),
            capacidad_maxima=NPC_GYM_CAPACITY,
            recursos=0,
            calidad_entrenamiento=1,
            popularidad=40,
        )
        gym.save()
        gym.seed_starter_facilities()
    elif gym.capacidad_maxima < 2:
        gym.capacidad_maxima = NPC_GYM_CAPACITY
        gym.save(update_fields=["capacidad_maxima"])
    return gym


@transaction.atomic
def seed_default_rivals(*, force: bool = False) -> list:
    """
    Ensure the two default NPC boxers exist and are active.

    Returns the list of rival Boxer instances (created or existing).
    """
    from .combat_catalog import seed_combat_catalog

    seed_combat_catalog()
    gym = ensure_npc_gym()
    rivals = []
    for spec in DEFAULT_RIVAL_SPECS:
        existing = gym.boxers.filter(nombre=spec["nombre"], apodo=spec["apodo"]).first()
        if existing and not force:
            if not existing.activo:
                existing.activo = True
                existing.save(update_fields=["activo"])
            rivals.append(existing)
            continue

        if existing and force:
            existing.delete()

        postura = Postura.objects.get(nombre=spec["postura"])
        guardia = Guardia.objects.get(nombre=spec["guardia"])
        boxer = create_boxer(
            gym=gym,
            nombre=spec["nombre"],
            apodo=spec["apodo"],
            categoria_peso=spec["categoria_peso"],
            skill_bonuses=spec["skill_bonuses"],
            postura_actual=postura,
            guardia_actual=guardia,
        )
        golpes = list(Golpe.objects.filter(nombre__in=spec["golpes"]))
        if golpes:
            # Preserve declared order.
            by_name = {g.nombre: g for g in golpes}
            ordered = [by_name[n] for n in spec["golpes"] if n in by_name]
            boxer.set_golpes_preferidos(ordered)
        rivals.append(boxer)
    return rivals


def default_rival_queryset():
    """Active boxers belonging to the NPC rivals gym (may be empty before seed)."""
    from .models import Boxer

    return Boxer.objects.filter(
        activo=True,
        gym__nombre=NPC_GYM_NOMBRE,
        gym__manager__username=NPC_MANAGER_USERNAME,
    ).select_related("gym", "postura_actual", "guardia_actual")
