"""
Boxer stub — enough fields to express Gym → Boxer ownership.

Full fight attributes belong in later milestones; keep this lean.
"""

from django.db import models


class Boxer(models.Model):
    """Pugilist belonging to a gym."""

    gym = models.ForeignKey(
        "gyms.Gym",
        on_delete=models.CASCADE,
        related_name="boxers",
        help_text="Gym this boxer belongs to.",
    )
    nombre = models.CharField(max_length=150)
    activo = models.BooleanField(
        default=True,
        help_text="Whether the boxer is active on the roster.",
    )
    fecha_alta = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["nombre"]
        verbose_name = "boxer"
        verbose_name_plural = "boxers"

    def __str__(self) -> str:
        return self.nombre
