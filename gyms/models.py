"""
Gym owned by a manager (User).

A manager may own many gyms; each gym later hosts many boxers.
"""

from django.conf import settings
from django.db import models


class Gym(models.Model):
    """Gimnasio managed by a User (manager)."""

    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="gyms",
        help_text="Manager that owns this gym.",
    )
    nombre = models.CharField(max_length=150)
    ubicacion = models.CharField(max_length=200, blank=True)
    nivel = models.PositiveSmallIntegerField(
        default=1,
        help_text="Gym level (progression).",
    )
    recursos = models.PositiveIntegerField(
        default=0,
        help_text="Available gym resources / facility points.",
    )
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "gym"
        verbose_name_plural = "gyms"

    def __str__(self) -> str:
        return self.nombre
