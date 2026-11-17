"""Registration forms for managers (email + Google social signup)."""

from django import forms
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from allauth.account.forms import SignupForm
from allauth.socialaccount.forms import SignupForm as SocialSignupForm
from allauth.utils import set_form_field_order


class ManagerProfileFieldsMixin:
    """Shared manager profile fields for local and social signup."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["display_name"] = forms.CharField(
            label=_("Nombre del manager"),
            max_length=100,
            widget=forms.TextInput(
                attrs={
                    "placeholder": _("Tu nombre público"),
                    "autocomplete": "name",
                }
            ),
        )
        self.fields["country"] = forms.CharField(
            label=_("País / región"),
            max_length=100,
            widget=forms.TextInput(
                attrs={
                    "placeholder": _("Ej. España, México, Argentina…"),
                    "autocomplete": "country-name",
                }
            ),
        )
        self.fields["terms_accepted"] = forms.BooleanField(
            label=_("Acepto los términos y condiciones"),
            required=True,
            error_messages={
                "required": _("Debes aceptar los términos y condiciones."),
            },
        )
        # Re-apply after adding custom fields (allauth orders earlier in MRO).
        if hasattr(self, "field_order"):
            set_form_field_order(self, self.field_order)

    def apply_manager_profile(self, user) -> None:
        user.display_name = self.cleaned_data["display_name"].strip()
        user.country = self.cleaned_data["country"].strip()
        user.terms_accepted = True
        user.terms_accepted_at = timezone.now()
        user.save(
            update_fields=[
                "display_name",
                "country",
                "terms_accepted",
                "terms_accepted_at",
            ]
        )


class ManagerSignupForm(ManagerProfileFieldsMixin, SignupForm):
    """Email/password signup with manager name, country, and terms."""

    field_order = [
        "email",
        "display_name",
        "country",
        "password1",
        "password2",
        "terms_accepted",
    ]

    def signup(self, request, user):
        self.apply_manager_profile(user)


class ManagerSocialSignupForm(ManagerProfileFieldsMixin, SocialSignupForm):
    """Complete Google signup with manager profile fields."""

    field_order = [
        "email",
        "display_name",
        "country",
        "terms_accepted",
    ]

    def signup(self, request, user):
        self.apply_manager_profile(user)
