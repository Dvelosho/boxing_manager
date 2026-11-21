"""Forms for adding / editing planned training sessions."""

from django import forms

from boxers.models import (
    COMBO_CATALOG,
    PHYSICAL_FIELDS,
    TECHNIQUE_CATALOG,
    TRAINABLE_DERIVED_FIELDS,
)

from .models import Intensity, SessionType


class TrainingSessionForm(forms.Form):
    session_type = forms.ChoiceField(choices=SessionType.choices, label="Tipo")
    day = forms.DateField(label="Día", widget=forms.DateInput(attrs={"type": "date"}))
    start_time = forms.TimeField(
        label="Desde",
        widget=forms.TimeInput(attrs={"type": "time"}, format="%H:%M"),
        input_formats=["%H:%M", "%H:%M:%S"],
    )
    end_time = forms.TimeField(
        label="Hasta",
        widget=forms.TimeInput(attrs={"type": "time"}, format="%H:%M"),
        input_formats=["%H:%M", "%H:%M:%S"],
    )
    intensity = forms.ChoiceField(
        choices=Intensity.choices,
        initial=Intensity.MEDIUM,
        label="Intensidad",
    )
    focus_skill = forms.ChoiceField(required=False, label="Foco (skill/atributo)")
    focus_technique_slug = forms.ChoiceField(required=False, label="Técnica")
    focus_combo_slug = forms.ChoiceField(required=False, label="Combo")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        skill_choices = [("", "—")] + [
            (f, f.title()) for f in TRAINABLE_DERIVED_FIELDS
        ] + [(f, f.title()) for f in PHYSICAL_FIELDS]
        self.fields["focus_skill"].choices = skill_choices
        self.fields["focus_technique_slug"].choices = [("", "—")] + [
            (t["slug"], t["nombre"]) for t in TECHNIQUE_CATALOG
        ]
        self.fields["focus_combo_slug"].choices = [("", "—")] + [
            (c["slug"], c["nombre"]) for c in COMBO_CATALOG
        ]
