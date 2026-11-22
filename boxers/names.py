"""Spanish boxing-flavored random names + apodos for boxer creation."""

from __future__ import annotations

import random
from typing import TypedDict


class SpanishIdentity(TypedDict):
    nombre: str
    apodo: str


# Paired identities keep nombre + apodo coherent (fun / Spanish ring flavor).
SPANISH_BOXING_IDENTITIES: tuple[SpanishIdentity, ...] = (
    {"nombre": "Tomás Ríos", "apodo": "El Martillo"},
    {"nombre": "Lucía Navarro", "apodo": "La Cobra"},
    {"nombre": "Mateo Vargas", "apodo": "El Relámpago"},
    {"nombre": "Camila Soto", "apodo": "La Pantera"},
    {"nombre": "Diego Morales", "apodo": "Puño de Hierro"},
    {"nombre": "Valentina Cruz", "apodo": "La Furia"},
    {"nombre": "Andrés Peña", "apodo": "El Toro"},
    {"nombre": "Sofía Mendoza", "apodo": "La Fantasma"},
    {"nombre": "Héctor Blanco", "apodo": "El Canelo"},
    {"nombre": "Isabela Rojas", "apodo": "La Daga"},
    {"nombre": "Ramiro Castillo", "apodo": "El Gallo"},
    {"nombre": "Jimena Ortega", "apodo": "La Bruja"},
    {"nombre": "Nicolás Herrera", "apodo": "El Espectro"},
    {"nombre": "Paula Jiménez", "apodo": "La Máquina"},
    {"nombre": "Esteban Vidal", "apodo": "El Cascabel"},
    {"nombre": "Renata Fuentes", "apodo": "La Centella"},
    {"nombre": "Óscar Delgado", "apodo": "El Muro"},
    {"nombre": "Catalina Paredes", "apodo": "La Sombra"},
    {"nombre": "Bruno Salazar", "apodo": "El Tornado"},
    {"nombre": "Elena Quiroga", "apodo": "La Rosa Negra"},
)


def random_spanish_identity(*, rng: random.Random | None = None) -> SpanishIdentity:
    """Pick a random Spanish nombre + matching apodo for the create form."""
    picker = rng if rng is not None else random
    pick = picker.choice(SPANISH_BOXING_IDENTITIES)
    return {"nombre": pick["nombre"], "apodo": pick["apodo"]}
