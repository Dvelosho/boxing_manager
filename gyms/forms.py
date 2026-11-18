"""Forms for creating and customizing a manager's gym."""

from django import forms

from .models import Gym


class GymCreateForm(forms.ModelForm):
    """First-gym / new-gym form: name, location, description, optional logo."""

    class Meta:
        model = Gym
        fields = ("nombre", "ubicacion", "descripcion", "logo")
        labels = {
            "nombre": "Nombre del gimnasio",
            "ubicacion": "Ciudad / ubicación",
            "descripcion": "Descripción corta",
            "logo": "Logo / avatar (opcional)",
        }
        widgets = {
            "nombre": forms.TextInput(
                attrs={"placeholder": "Ej. Club Puño de Oro", "autocomplete": "organization"}
            ),
            "ubicacion": forms.TextInput(
                attrs={"placeholder": "Ej. Madrid", "autocomplete": "address-level2"}
            ),
            "descripcion": forms.TextInput(
                attrs={
                    "placeholder": "Un par de líneas sobre tu gym",
                    "maxlength": 280,
                }
            ),
        }
        help_texts = {
            "descripcion": "Máximo 280 caracteres.",
            "logo": "PNG o JPG. Se guarda en MEDIA_ROOT/gym_logos/.",
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["nombre"].required = True
        self.fields["ubicacion"].required = True
