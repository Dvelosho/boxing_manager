"""Forms for initial boxer creation (primary-stat point pool)."""

from django import forms
from django.core.exceptions import ValidationError as DjangoValidationError

from .models import (
    CREATION_PRIMARY_BASE,
    CREATION_PRIMARY_POOL,
    MAX_GOLPES_PREFERIDOS,
    PRIMARY_FIELDS,
    Golpe,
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

STAT_DESCRIPTIONS = {
    "fuerza": (
        "Potencia bruta. Alimenta el daño y parte de la defensa. "
        "Útil para knockouts y presión."
    ),
    "agilidad": (
        "Reflejos y pie. Alimenta la velocidad y el equilibrio. "
        "Útil para entrar, salir y esquivar."
    ),
    "vitalidad": (
        "Fondo y recuperación. Alimenta la resistencia y parte de la defensa. "
        "Útil para aguantar asaltos largos."
    ),
}

WEIGHT_CATEGORY_DESCRIPTIONS = {
    WeightCategory.MOSCA: "Categoría más ligera; perfiles ágiles y compactos.",
    WeightCategory.GALLO: "Peso gallo: velocidad con un poco más de pegada.",
    WeightCategory.PLUMA: "Pluma: equilibrio entre movilidad y potencia.",
    WeightCategory.LIGERO: "Ligero: versátil; buen punto de partida.",
    WeightCategory.SUPERLIGERO: "Superligero: más masa sin perder demasiado ritmo.",
    WeightCategory.WELTER: "Welter: potencia media y alcance cómodo.",
    WeightCategory.MEDIO: "Medio: más daño y resistencia; menos velocidad pura.",
    WeightCategory.SEMIPESADO: "Semipesado: pegada dura y cuerpo robusto.",
    WeightCategory.PESADO: "Pesado: máxima potencia; el físico es más voluminoso.",
}

# Sensible default spend of the creation pool (sums to CREATION_PRIMARY_POOL).
DEFAULT_SKILL_BONUSES = {
    "fuerza": 10,
    "agilidad": 10,
    "vitalidad": 10,
}

_STAT_MAX_BONUS = 100 - CREATION_PRIMARY_BASE


class BoxerCreateForm(forms.Form):
    """Name, nickname, weight class, stance, guard, punches, photo, primary pool."""

    nombre = forms.CharField(
        label="Nombre",
        max_length=150,
        widget=forms.TextInput(attrs={"autocomplete": "name", "id": "id_nombre"}),
    )
    apodo = forms.CharField(
        label="Apodo",
        max_length=80,
        required=False,
        widget=forms.TextInput(
            attrs={"placeholder": "Opcional", "id": "id_apodo"}
        ),
    )
    categoria_peso = forms.ChoiceField(
        label="Categoría de peso",
        choices=WeightCategory.choices,
        initial=WeightCategory.LIGERO,
        help_text="Define el físico base (edad, peso, altura y alcance).",
    )
    postura_actual = forms.ModelChoiceField(
        label="Postura de combate",
        queryset=Postura.objects.all(),
        required=True,
        widget=forms.RadioSelect,
        empty_label=None,
        help_text="Cómo colocas los pies y el centro de gravedad en el ring.",
    )
    guardia_actual = forms.ModelChoiceField(
        label="Guardia preferida",
        queryset=Guardia.objects.all(),
        required=True,
        widget=forms.RadioSelect,
        empty_label=None,
        help_text="Cómo proteges la cara y el cuerpo; cambia bonos y penalizaciones.",
    )
    golpes_preferidos = forms.ModelMultipleChoiceField(
        label="Golpes preferidos",
        queryset=Golpe.objects.all(),
        required=False,
        widget=forms.CheckboxSelectMultiple,
        help_text=(
            f"Hasta {MAX_GOLPES_PREFERIDOS} golpes que priorizarás en combate "
            "(puedes cambiarlos después en el perfil)."
        ),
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
                    f"{STAT_DESCRIPTIONS[field]} "
                    f"Puntos extra sobre la base {CREATION_PRIMARY_BASE} "
                    f"(máx. {_STAT_MAX_BONUS})."
                ),
            )

    def clean_golpes_preferidos(self):
        golpes = list(self.cleaned_data.get("golpes_preferidos") or [])
        if len(golpes) > MAX_GOLPES_PREFERIDOS:
            raise DjangoValidationError(
                f"Máximo {MAX_GOLPES_PREFERIDOS} golpes preferidos."
            )
        return golpes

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
