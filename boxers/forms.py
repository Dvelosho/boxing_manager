"""Forms for initial boxer creation (primary-stat point pool)."""

from django import forms
from django.core.exceptions import ValidationError as DjangoValidationError

from .models import (
    CREATION_PRIMARY_BASE,
    CREATION_PRIMARY_POOL,
    PRIMARY_FIELDS,
    Guardia,
    Postura,
    WeightCategory,
)
from .services import validate_skill_allocation

STAT_LABELS = {
    "fuerza": "Fuerza",
    "agilidad": "Agilidad",
    "vitalidad": "Vitalidad",
}

# Sensible default spend of the creation pool (sums to CREATION_PRIMARY_POOL).
DEFAULT_SKILL_BONUSES = {
    "fuerza": 10,
    "agilidad": 10,
    "vitalidad": 10,
}

_STAT_MAX_BONUS = 100 - CREATION_PRIMARY_BASE


class BoxerCreateForm(forms.Form):
    """Name, nickname, weight class, stance, guard, optional photo, primary allocation."""

    nombre = forms.CharField(
        label="Nombre",
        max_length=150,
        widget=forms.TextInput(attrs={"autocomplete": "name"}),
    )
    apodo = forms.CharField(
        label="Apodo",
        max_length=80,
        required=False,
        widget=forms.TextInput(attrs={"placeholder": "Opcional"}),
    )
    categoria_peso = forms.ChoiceField(
        label="Categoría de peso",
        choices=WeightCategory.choices,
        initial=WeightCategory.LIGERO,
    )
    postura_actual = forms.ModelChoiceField(
        label="Postura de combate",
        queryset=Postura.objects.all(),
        required=True,
    )
    guardia_actual = forms.ModelChoiceField(
        label="Guardia preferida",
        queryset=Guardia.objects.all(),
        required=True,
    )
    foto = forms.ImageField(
        label="Foto / avatar",
        required=False,
        help_text="Opcional. PNG o JPG.",
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Defaults from catalog seed (Ortodoxa / Clásica).
        if not self.is_bound:
            ortodoxa = Postura.objects.filter(nombre="Ortodoxa").first()
            clasica = Guardia.objects.filter(nombre="Clásica").first()
            if ortodoxa:
                self.fields["postura_actual"].initial = ortodoxa.pk
            if clasica:
                self.fields["guardia_actual"].initial = clasica.pk
        for field in PRIMARY_FIELDS:
            self.fields[f"skill_{field}"] = forms.IntegerField(
                label=STAT_LABELS[field],
                min_value=0,
                max_value=_STAT_MAX_BONUS,
                initial=DEFAULT_SKILL_BONUSES[field],
                help_text=(
                    f"Puntos extra sobre la base {CREATION_PRIMARY_BASE} "
                    f"(máx. {_STAT_MAX_BONUS})."
                ),
            )

    def clean(self):
        cleaned = super().clean()
        bonuses = {
            field: cleaned.get(f"skill_{field}", 0) for field in PRIMARY_FIELDS
        }
        try:
            validate_skill_allocation(bonuses)
        except DjangoValidationError as exc:
            if hasattr(exc, "error_dict"):
                for key, error_list in exc.error_dict.items():
                    messages = [e.message for e in error_list]
                    if key == "__all__":
                        self.add_error(None, messages)
                    elif key in PRIMARY_FIELDS:
                        self.add_error(f"skill_{key}", messages)
                    else:
                        self.add_error(None, messages)
            else:
                self.add_error(None, exc.messages)
        cleaned["skill_bonuses"] = bonuses
        cleaned["pool_total"] = sum(int(bonuses.get(f, 0) or 0) for f in PRIMARY_FIELDS)
        cleaned["pool_required"] = CREATION_PRIMARY_POOL
        cleaned["skill_base"] = CREATION_PRIMARY_BASE
        return cleaned
