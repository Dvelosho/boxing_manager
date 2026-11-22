"""Forms for scheduling matches (pre-fight instructions are stub fields)."""

from __future__ import annotations

from django import forms

from boxers.models import COMBO_CATALOG, TECHNIQUE_CATALOG, Boxer

from .models import MatchType


class ScheduleMatchForm(forms.Form):
    boxer_a = forms.ModelChoiceField(
        queryset=Boxer.objects.none(),
        label="Tu boxer (local)",
    )
    boxer_b = forms.ModelChoiceField(
        queryset=Boxer.objects.none(),
        label="Oponente",
    )
    scheduled_date = forms.DateField(
        label="Fecha",
        widget=forms.DateInput(attrs={"type": "date"}),
    )
    match_type = forms.ChoiceField(
        choices=MatchType.choices,
        initial=MatchType.AMISTOSO,
        label="Tipo de combate",
    )
    # Stub: optional pre-fight technique instructions (later UI will expand).
    instructions_a = forms.MultipleChoiceField(
        required=False,
        label="Instrucciones previas (A) — stub",
        help_text="Técnicas/combos a priorizar. Se usarán más adelante; por ahora sesgan levemente la simulación.",
    )
    simulation_seed = forms.CharField(
        required=False,
        max_length=64,
        label="Semilla (opcional)",
        help_text="Para reproducir el mismo combate en pruebas.",
        widget=forms.TextInput(attrs={"placeholder": "ej. demo-seed-1"}),
    )

    def __init__(self, *args, manager=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.manager = manager
        owned = Boxer.objects.filter(
            gym__manager=manager, activo=True
        ).select_related("gym").order_by("nombre")
        # Prefer default NPC rivals first, then other active boxers.
        from boxers.default_rivals import NPC_GYM_NOMBRE, NPC_MANAGER_USERNAME

        opponents = (
            Boxer.objects.filter(activo=True)
            .select_related("gym", "gym__manager")
            .order_by("nombre")
        )
        self.fields["boxer_a"].queryset = owned
        self.fields["boxer_b"].queryset = opponents
        self.fields["boxer_b"].label_from_instance = self._opponent_label
        self.fields["boxer_a"].label_from_instance = (
            lambda b: f"{b.display_name} ({b.gym.nombre})"
        )
        self._npc_gym_nombre = NPC_GYM_NOMBRE
        self._npc_username = NPC_MANAGER_USERNAME

        instruction_choices = (
            [(t["slug"], t["nombre"]) for t in TECHNIQUE_CATALOG]
            + [(c["slug"], c["nombre"]) for c in COMBO_CATALOG]
        )
        self.fields["instructions_a"].choices = instruction_choices

    def _opponent_label(self, boxer: Boxer) -> str:
        label = f"{boxer.display_name} — {boxer.gym.nombre}"
        manager = getattr(boxer.gym, "manager", None)
        if (
            boxer.gym.nombre == getattr(self, "_npc_gym_nombre", "")
            or (manager and manager.username == getattr(self, "_npc_username", ""))
        ):
            return f"{label} (rival por defecto)"
        return label

    def clean(self):
        cleaned = super().clean()
        a = cleaned.get("boxer_a")
        b = cleaned.get("boxer_b")
        if a and b and a.pk == b.pk:
            self.add_error("boxer_b", "Elige un oponente distinto.")
        return cleaned
