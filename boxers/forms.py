"""Forms for initial boxer creation (skill point pool)."""

from django import forms
from django.core.exceptions import ValidationError as DjangoValidationError

from .models import (
    CORE_SKILL_FIELDS,
    CREATION_SKILL_BASE,
    CREATION_SKILL_POOL,
    WeightCategory,
)
from .services import validate_skill_allocation

SKILL_LABELS = {
    "jab": "Jab",
    "cross": "Cross",
    "hook": "Hook",
    "uppercut": "Uppercut",
    "defensa": "Defensa",
    "movimiento": "Movimiento",
}

# Sensible default spend of the creation pool (sums to CREATION_SKILL_POOL).
DEFAULT_SKILL_BONUSES = {
    "jab": 8,
    "cross": 7,
    "hook": 7,
    "uppercut": 6,
    "defensa": 6,
    "movimiento": 6,
}

_SKILL_MAX_BONUS = 100 - CREATION_SKILL_BASE


class BoxerCreateForm(forms.Form):
    """Name, nickname, weight class, optional photo, and skill-point allocation."""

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
    foto = forms.ImageField(
        label="Foto / avatar",
        required=False,
        help_text="Opcional. PNG o JPG.",
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in CORE_SKILL_FIELDS:
            self.fields[f"skill_{field}"] = forms.IntegerField(
                label=SKILL_LABELS[field],
                min_value=0,
                max_value=_SKILL_MAX_BONUS,
                initial=DEFAULT_SKILL_BONUSES[field],
                help_text=(
                    f"Puntos extra sobre la base {CREATION_SKILL_BASE} "
                    f"(máx. {_SKILL_MAX_BONUS})."
                ),
            )

    def clean(self):
        cleaned = super().clean()
        bonuses = {
            field: cleaned.get(f"skill_{field}", 0) for field in CORE_SKILL_FIELDS
        }
        try:
            validate_skill_allocation(bonuses)
        except DjangoValidationError as exc:
            if hasattr(exc, "error_dict"):
                for key, error_list in exc.error_dict.items():
                    messages = [e.message for e in error_list]
                    if key == "__all__":
                        self.add_error(None, messages)
                    elif key in CORE_SKILL_FIELDS:
                        self.add_error(f"skill_{key}", messages)
                    else:
                        self.add_error(None, messages)
            else:
                self.add_error(None, exc.messages)
        cleaned["skill_bonuses"] = bonuses
        cleaned["pool_total"] = sum(int(bonuses.get(f, 0) or 0) for f in CORE_SKILL_FIELDS)
        cleaned["pool_required"] = CREATION_SKILL_POOL
        cleaned["skill_base"] = CREATION_SKILL_BASE
        return cleaned
