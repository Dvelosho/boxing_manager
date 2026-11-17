"""
Custom user model for boxing managers.

Extends Django's AbstractUser with lean manager-facing fields used by the
economy and gym ownership relations. Keep this model minimal; add game
mechanics in dedicated apps (economy, matches, etc.).
"""

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Manager account: owns gyms and holds economy balance."""

    display_name = models.CharField(
        max_length=100,
        blank=True,
        help_text="Public name shown in the UI (falls back to username).",
    )
    balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Credits / money available to the manager.",
    )
    bio = models.TextField(blank=True, help_text="Optional short profile text.")

    class Meta:
        verbose_name = "manager"
        verbose_name_plural = "managers"

    def __str__(self) -> str:
        return self.display_name or self.username
