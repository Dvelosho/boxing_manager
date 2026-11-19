"""Helpers for creating starter gyms and applying upgrade hooks."""

from django.db import transaction

from .models import (
    STARTER_CAPACITY,
    STARTER_GYM_POPULARITY,
    STARTER_RESOURCES,
    STARTER_TRAINING_QUALITY,
    Gym,
)


@transaction.atomic
def create_starter_gym(*, manager, nombre: str, ubicacion: str = "", descripcion: str = "", logo=None) -> Gym:
    """
    Create a starter gym with initial resources, capacity 2, and facilities.

    Staff slots (kinesiologist / nutritionist) start empty.
    Grants starter Chauch to the manager once (see economy.services).
    """
    gym = Gym(
        manager=manager,
        nombre=nombre,
        ubicacion=ubicacion,
        descripcion=descripcion,
        logo=logo,
        nivel=1,
        recursos=STARTER_RESOURCES,
        capacidad_maxima=STARTER_CAPACITY,
        calidad_entrenamiento=STARTER_TRAINING_QUALITY,
        kinesiologo="",
        nutricionista="",
        upgrade_capacity_level=0,
        upgrade_training_level=0,
        popularidad=STARTER_GYM_POPULARITY,
    )
    gym.save()
    gym.seed_starter_facilities()
    # Lazy import avoids circular import at app load (economy → gyms).
    from economy.services import ensure_starter_chauch

    ensure_starter_chauch(manager)
    return gym
