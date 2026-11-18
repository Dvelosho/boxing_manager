"""
Boxer stub — enough fields to express Gym → Boxer ownership.

Enforces gym capacity when saving new boxers. Full fight attributes belong
in later milestones; keep this lean.
"""

from django.core.exceptions import ValidationError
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

    def clean(self) -> None:
        super().clean()
        if self.gym_id is None:
            return
        # Existing boxers keep their slot; only block new joins over capacity.
        if self.pk is None and not self.gym.can_add_boxer():
            raise ValidationError(
                {
                    "gym": (
                        f"El gimnasio «{self.gym.nombre}» está al máximo "
                        f"({self.gym.capacidad_maxima} boxers). "
                        "Amplía la capacidad con una mejora."
                    )
                }
            )

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)
