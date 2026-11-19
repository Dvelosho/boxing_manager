"""
Custom user model for boxing managers.

Extends Django's AbstractUser with lean manager-facing fields used by the
economy and gym ownership relations. Keep this model minimal; add game
mechanics in dedicated apps (economy, matches, etc.).
"""

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    """Manager account: owns gyms and holds economy balance."""

    display_name = models.CharField(
        max_length=100,
        blank=True,
        help_text="Public name shown in the UI (falls back to username).",
    )
    country = models.CharField(
        max_length=100,
        blank=True,
        help_text="Country or region of the manager.",
    )
    terms_accepted = models.BooleanField(
        default=False,
        help_text="Whether the manager accepted the terms and conditions.",
    )
    terms_accepted_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When the terms were accepted.",
    )
    balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Chauch available to the manager (main in-game currency).",
    )
    bio = models.TextField(blank=True, help_text="Optional short profile text.")
    timezone = models.CharField(
        max_length=64,
        default="Europe/Madrid",
        blank=True,
        help_text=(
            "Official IANA timezone for the manager (rest-at-21:00 training "
            "resolution). Assumption: defaults to Europe/Madrid when blank."
        ),
    )

    class Meta:
        verbose_name = "manager"
        verbose_name_plural = "managers"

    def __str__(self) -> str:
        return self.display_name or self.username

    def accept_terms(self) -> None:
        """Mark terms as accepted and stamp the acceptance time."""
        self.terms_accepted = True
        if self.terms_accepted_at is None:
            self.terms_accepted_at = timezone.now()
