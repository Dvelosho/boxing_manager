"""
Match scheduling, weekly-cap enforcement, skill-based simulation, and Chauch hooks.

Simulation is deterministic given ``simulation_seed``. PASO 4 reads
``ConfiguracionCombate`` (guard/stance % mods, golpe_1/golpe_2, energy costs).
Pre-fight technique instructions remain a light bias when no combat config.
"""

from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q

from boxers.models import (
    COMBO_CATALOG,
    TECHNIQUE_CATALOG,
    ActivityState,
    Boxer,
    ConfiguracionCombate,
    Golpe,
)
from economy.models import DEFAULT_EVENT_PRIZE, DEFAULT_FIGHT_WIN_PRIZE
from economy.services import credit_fight_win, credit_prize
from gyms.models import Gym

from .models import (
    ROUNDS_BY_TYPE,
    Match,
    MatchStatus,
    MatchType,
    ResultMethod,
)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

PUNCH_TYPES = ("jab", "cross", "hook", "uppercut", "body_shot", "overhand")

# Catalog Golpe.nombre → sim key used in logs / legacy weights.
GOLPE_NOMBRE_TO_KEY = {
    "Jab": "jab",
    "Cross": "cross",
    "Hook": "hook",
    "Uppercut": "uppercut",
    "Body Shot": "body_shot",
    "Overhand": "overhand",
}

LEGACY_PUNCH_POWER = {
    "jab": 4.0,
    "cross": 7.0,
    "hook": 8.5,
    "uppercut": 9.5,
    "body_shot": 6.5,
    "overhand": 10.0,
}

# When energy cannot cover preferred punches, fall back to Jab (or half power).
LOW_ENERGY_POWER_FACTOR = 0.55

WIN_PAYOUT = {
    MatchType.AMISTOSO: Decimal("150.00"),
    MatchType.RANKING: DEFAULT_FIGHT_WIN_PRIZE,
    MatchType.TITULO: Decimal("450.00"),
}
TITLE_PRIZE_BONUS = DEFAULT_EVENT_PRIZE

INSTRUCTION_WEIGHT_BONUS = 1.35

WIN_MORAL = 8
LOSS_MORAL = -10
DRAW_MORAL = -2
WIN_POP = {MatchType.AMISTOSO: 1, MatchType.RANKING: 3, MatchType.TITULO: 6}
LOSS_POP = {MatchType.AMISTOSO: 0, MatchType.RANKING: -1, MatchType.TITULO: -2}

# Standing-room bar (mirrors packages/sim-core knockdownRules).
STANDING_BASE_THRESHOLD = 35.0
STANDING_RESISTENCIA_COEF = 0.4
STANDING_VITALIDAD_COEF = 0.2
STANDING_FUERZA_COEF = 0.12
STANDING_MIN_THRESHOLD = 20.0
STANDING_MAX_THRESHOLD = 80.0
STANDING_RESIDUAL_PER_KD = 5.0
STANDING_RESIDUAL_MAX_FRAC = 0.65
STANDING_RESIDUAL_GETUP_PENALTY = 0.04


def iso_week_key(d: date) -> tuple[int, int]:
    iso = d.isocalendar()
    return int(iso.year), int(iso.week)


def manager_has_match_in_week(
    *,
    manager_id: int,
    scheduled_date: date,
    exclude_match_id: int | None = None,
) -> Match | None:
    """Return an existing match in the same ISO week for this manager, if any."""
    year, week = iso_week_key(scheduled_date)
    qs = Match.objects.filter(
        Q(boxer_a__gym__manager_id=manager_id) | Q(boxer_b__gym__manager_id=manager_id)
    ).select_related("boxer_a", "boxer_b")
    if exclude_match_id:
        qs = qs.exclude(pk=exclude_match_id)
    for match in qs:
        if iso_week_key(match.scheduled_date) == (year, week):
            return match
    return None


def assert_weekly_cap(
    *,
    manager_id: int,
    scheduled_date: date,
    exclude_match_id: int | None = None,
) -> None:
    conflict = manager_has_match_in_week(
        manager_id=manager_id,
        scheduled_date=scheduled_date,
        exclude_match_id=exclude_match_id,
    )
    if conflict is not None:
        y, w = iso_week_key(scheduled_date)
        raise ValidationError(
            {
                "scheduled_date": (
                    f"Ya tienes un combate la semana ISO {y}-W{w:02d} "
                    f"({conflict}). Solo se permite uno por semana."
                )
            }
        )


def default_rounds_for(match_type: str) -> int:
    return ROUNDS_BY_TYPE.get(match_type, 4)


def clamp_stat(value: int, lo: int = 0, hi: int = 100) -> int:
    return max(lo, min(hi, int(value)))


def standing_threshold_for(boxer: Boxer) -> float:
    """Standing-room capacity from vitalidad, fuerza and resistencia."""
    raw = (
        STANDING_BASE_THRESHOLD
        + float(boxer.resistencia) * STANDING_RESISTENCIA_COEF
        + float(boxer.vitalidad) * STANDING_VITALIDAD_COEF
        + float(boxer.fuerza) * STANDING_FUERZA_COEF
    )
    return max(STANDING_MIN_THRESHOLD, min(STANDING_MAX_THRESHOLD, raw))


def clamp_fight_residual(residual: float, threshold: float) -> float:
    cap = threshold * STANDING_RESIDUAL_MAX_FRAC
    return max(0.0, min(cap, residual))


def standing_snapshot(fighter: "FighterState") -> dict[str, float]:
    remaining = max(0.0, fighter.standing_threshold - fighter.round_standing_damage)
    ratio = (
        remaining / fighter.standing_threshold if fighter.standing_threshold > 0 else 0.0
    )
    return {
        "threshold": round(fighter.standing_threshold, 1),
        "round_damage": round(fighter.round_standing_damage, 1),
        "residual": round(fighter.fight_residual, 1),
        "remaining": round(remaining, 1),
        "ratio": round(ratio, 4),
    }


# ---------------------------------------------------------------------------
# Scheduling
# ---------------------------------------------------------------------------


@transaction.atomic
def schedule_match(
    *,
    manager,
    boxer_a: Boxer,
    boxer_b: Boxer,
    scheduled_date: date,
    match_type: str = MatchType.AMISTOSO,
    instructions_a: list | None = None,
    instructions_b: list | None = None,
    simulation_seed: str = "",
) -> Match:
    """
    Create a pending match. ``boxer_a`` must belong to ``manager``.
    Enforces the one-match-per-ISO-week rule for that manager.
    """
    if boxer_a.gym.manager_id != manager.pk:
        raise ValidationError({"boxer_a": "Debes poseer al boxer local (A)."})
    if boxer_a.pk == boxer_b.pk:
        raise ValidationError({"boxer_b": "Un boxer no puede pelear contra sí mismo."})
    if not boxer_a.activo or not boxer_b.activo:
        raise ValidationError("Ambos boxers deben estar activos.")
    if boxer_a.estado == ActivityState.INJURED:
        raise ValidationError({"boxer_a": "El boxer local está lesionado."})
    if boxer_b.estado == ActivityState.INJURED:
        raise ValidationError({"boxer_b": "El oponente está lesionado."})

    assert_weekly_cap(manager_id=manager.pk, scheduled_date=scheduled_date)

    if boxer_b.gym.manager_id != manager.pk:
        assert_weekly_cap(
            manager_id=boxer_b.gym.manager_id,
            scheduled_date=scheduled_date,
        )

    match = Match(
        boxer_a=boxer_a,
        boxer_b=boxer_b,
        scheduled_date=scheduled_date,
        match_type=match_type,
        status=MatchStatus.PENDING,
        rounds_scheduled=default_rounds_for(match_type),
        instructions_a=list(instructions_a or []),
        instructions_b=list(instructions_b or []),
        simulation_seed=simulation_seed or "",
    )
    match.save()
    return match


@transaction.atomic
def delete_scheduled_match(*, manager, match: Match) -> None:
    """
    Hard-delete a pending (fijada) match.

    Only managers involved in the bout (or staff) may delete; completed fights
    cannot be removed.
    """
    if match.status != MatchStatus.PENDING:
        raise ValidationError("Solo se pueden eliminar peleas pendientes / fijadas.")
    if not getattr(manager, "is_staff", False) and manager.pk not in match.managers_involved():
        raise ValidationError("No tienes permiso para eliminar este combate.")
    match.delete()


# ---------------------------------------------------------------------------
# Skill rating + fighter snapshot
# ---------------------------------------------------------------------------


def skill_offense(
    boxer: Boxer,
    *,
    daño: float | None = None,
    velocidad: float | None = None,
) -> float:
    d = float(boxer.daño if daño is None else daño)
    v = float(boxer.velocidad if velocidad is None else velocidad)
    return d * 0.55 + boxer.fuerza * 0.25 + v * 0.20


def skill_defense(
    boxer: Boxer,
    *,
    defensa: float | None = None,
) -> float:
    df = float(boxer.defensa if defensa is None else defensa)
    return df * 0.45 + boxer.equilibrio * 0.30 + boxer.agilidad * 0.25


def skill_chin(boxer: Boxer) -> float:
    # tenacidad removed — chin leans on vitalidad + resistencia.
    return boxer.vitalidad * 0.55 + boxer.resistencia * 0.25 + boxer.salud * 0.2


def apply_style_percent_mods(
    daño: float,
    velocidad: float,
    defensa: float,
    *,
    guardia=None,
    postura=None,
) -> tuple[float, float, float]:
    """
    Apply Guardia + Postura fractional bonuses/penalties to effective attrs.

    Each source: attr *= (1 + bonificacion_attr - penalizacion_attr).
    """
    d, v, df = float(daño), float(velocidad), float(defensa)
    for source in (guardia, postura):
        if source is None:
            continue
        d *= 1.0 + float(source.bonificacion_daño) - float(source.penalizacion_daño)
        v *= 1.0 + float(source.bonificacion_velocidad) - float(
            source.penalizacion_velocidad
        )
        df *= 1.0 + float(source.bonificacion_defensa) - float(
            source.penalizacion_defensa
        )
    return max(1.0, d), max(1.0, v), max(1.0, df)


def net_style_modifier_summary(guardia=None, postura=None) -> dict[str, Any]:
    """
    Net % change vs baseline 100 for PreCombatSetup summary.

    Returns factors and percentage-point deltas for daño / velocidad / defensa.
    """
    d, v, df = apply_style_percent_mods(
        100.0, 100.0, 100.0, guardia=guardia, postura=postura
    )
    return {
        "daño_pct": round(d - 100.0, 2),
        "velocidad_pct": round(v - 100.0, 2),
        "defensa_pct": round(df - 100.0, 2),
        "daño_factor": round(d / 100.0, 4),
        "velocidad_factor": round(v / 100.0, 4),
        "defensa_factor": round(df / 100.0, 4),
        "summary": (
            f"Daño {d - 100.0:+.0f}% · Velocidad {v - 100.0:+.0f}% · "
            f"Defensa {df - 100.0:+.0f}%"
        ),
    }


def overall_rating(
    boxer: Boxer,
    *,
    daño: float | None = None,
    velocidad: float | None = None,
    defensa: float | None = None,
) -> float:
    """Composite used for decision bias — winner leans on skills."""
    form = (boxer.energia / 100) * 0.5 + (boxer.moral / 100) * 0.3 + (boxer.salud / 100) * 0.2
    return (
        skill_offense(boxer, daño=daño, velocidad=velocidad) * 0.4
        + skill_defense(boxer, defensa=defensa) * 0.3
        + skill_chin(boxer) * 0.2
        + form * 20
    )


def derive_seed(match: Match, explicit: str | None = None) -> str:
    if explicit:
        return str(explicit)
    if match.simulation_seed:
        return match.simulation_seed
    raw = f"{match.pk}:{match.boxer_a_id}:{match.boxer_b_id}:{match.scheduled_date.isoformat()}"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


@dataclass
class PreferredPunch:
    """Resolved Golpe used when ConfiguracionCombate is present."""

    key: str
    nombre: str
    costo_energia: int
    daño_base: float
    probabilidad_acierto: float
    velocidad_ejecucion: int


@dataclass
class PunchChoice:
    key: str
    nombre: str
    energy_cost: float
    daño_base: float | None = None
    probabilidad_acierto: float | None = None
    reduced: bool = False


@dataclass
class FighterState:
    boxer_id: int
    name: str
    hp: float
    energy: float
    max_hp: float
    max_energy: float
    offense: float
    defense: float
    chin: float
    velocidad: float
    fuerza: float
    skills: dict[str, int]
    known_techniques: list[str]
    instructions: list[str]
    effective_daño: float = 0.0
    effective_defensa: float = 0.0
    preferred_punches: list[PreferredPunch] = field(default_factory=list)
    use_combat_config: bool = False
    style: dict[str, Any] = field(default_factory=dict)
    knockdowns: int = 0
    punches_thrown: int = 0
    punches_landed: int = 0
    damage_dealt: float = 0.0
    rounds_won: int = 0
    standing_threshold: float = STANDING_BASE_THRESHOLD
    round_standing_damage: float = 0.0
    fight_residual: float = 0.0
    getup_penalty: float = 0.0

    def snapshot(self) -> dict[str, Any]:
        standing = standing_snapshot(self)
        data = {
            "boxer_id": self.boxer_id,
            "name": self.name,
            "hp": round(self.hp, 1),
            "energy": round(self.energy, 1),
            "max_hp": round(self.max_hp, 1),
            "max_energy": round(self.max_energy, 1),
            "knockdowns": self.knockdowns,
            "punches_thrown": self.punches_thrown,
            "punches_landed": self.punches_landed,
            "damage_dealt": round(self.damage_dealt, 1),
            "rounds_won": self.rounds_won,
            "standing": standing,
        }
        if self.use_combat_config:
            data["effective_daño"] = round(self.effective_daño, 2)
            data["effective_velocidad"] = round(self.velocidad, 2)
            data["effective_defensa"] = round(self.effective_defensa, 2)
            data["style"] = self.style
        return data


@dataclass
class SimResult:
    winner_id: int | None
    result_method: str
    score_a: int
    score_b: int
    rounds_completed: int
    round_log: list[dict[str, Any]] = field(default_factory=list)
    fight_stats: dict[str, Any] = field(default_factory=dict)
    seed: str = ""


def _golpe_to_preferred(golpe: Golpe) -> PreferredPunch:
    key = GOLPE_NOMBRE_TO_KEY.get(golpe.nombre, golpe.nombre.lower().replace(" ", "_"))
    return PreferredPunch(
        key=key,
        nombre=golpe.nombre,
        costo_energia=int(golpe.costo_energia),
        daño_base=float(golpe.daño_base),
        probabilidad_acierto=float(golpe.probabilidad_acierto),
        velocidad_ejecucion=int(golpe.velocidad_ejecucion),
    )


def _jab_fallback_punch() -> PreferredPunch:
    """Catalog Jab when preferred punches are unaffordable."""
    jab = Golpe.objects.filter(nombre="Jab").first()
    if jab is not None:
        return _golpe_to_preferred(jab)
    return PreferredPunch(
        key="jab",
        nombre="Jab",
        costo_energia=5,
        daño_base=10.0,
        probabilidad_acierto=0.85,
        velocidad_ejecucion=10,
    )


def _fighter_from_boxer(
    boxer: Boxer,
    instructions: list[str],
    config: ConfiguracionCombate | None = None,
) -> FighterState:
    max_hp = 80 + boxer.vitalidad * 0.40 + boxer.resistencia * 0.10 + boxer.salud * 0.10
    max_energy = 70 + boxer.energia * 0.2 + boxer.resistencia * 0.2
    from boxers.models import habilidad_entry_slug

    hab = boxer.habilidades_especiales or {}
    known = [
        slug
        for slug in (
            habilidad_entry_slug(e)
            for e in (
                list(hab.get("tecnicas") or [])
                + list(hab.get("combos") or [])
                + list(hab.get("defensas") or [])
            )
        )
        if slug
    ]

    eff_daño = float(boxer.daño)
    eff_vel = float(boxer.velocidad)
    eff_def = float(boxer.defensa)
    preferred: list[PreferredPunch] = []
    style: dict[str, Any] = {}
    use_config = config is not None

    if use_config:
        assert config is not None
        eff_daño, eff_vel, eff_def = apply_style_percent_mods(
            eff_daño,
            eff_vel,
            eff_def,
            guardia=config.guardia_elegida,
            postura=config.postura_elegida,
        )
        for golpe in (config.golpe_1, config.golpe_2):
            if golpe is not None:
                preferred.append(_golpe_to_preferred(golpe))
        style = {
            "guardia": config.guardia_elegida.nombre,
            "postura": config.postura_elegida.nombre,
            "golpes": [p.nombre for p in preferred],
        }

    punch_skill = int(round(eff_daño))
    if use_config and preferred:
        skills = {p.key: punch_skill for p in preferred}
    else:
        skills = {p: punch_skill for p in PUNCH_TYPES}

    threshold = standing_threshold_for(boxer)
    return FighterState(
        boxer_id=boxer.pk,
        name=boxer.display_name,
        hp=max_hp,
        energy=max_energy,
        max_hp=max_hp,
        max_energy=max_energy,
        offense=skill_offense(boxer, daño=eff_daño, velocidad=eff_vel),
        defense=skill_defense(boxer, defensa=eff_def),
        chin=skill_chin(boxer),
        velocidad=eff_vel,
        fuerza=float(boxer.fuerza),
        skills=skills,
        known_techniques=known,
        instructions=list(instructions or []),
        effective_daño=eff_daño,
        effective_defensa=eff_def,
        preferred_punches=preferred,
        use_combat_config=use_config,
        style=style,
        standing_threshold=threshold,
        round_standing_damage=0.0,
        fight_residual=0.0,
        getup_penalty=0.0,
    )


def _punch_weights(fighter: FighterState) -> list[tuple[str, float]]:
    weights: list[tuple[str, float]] = []
    for punch in PUNCH_TYPES:
        w = float(fighter.skills.get(punch, 20)) + 5.0
        if punch in fighter.instructions and punch in fighter.known_techniques:
            w *= INSTRUCTION_WEIGHT_BONUS
        elif punch in fighter.instructions:
            w *= 1.1
        weights.append((punch, w))
    return weights


def _weighted_pick(rng: random.Random, items: list[tuple[Any, float]]) -> Any:
    total = sum(w for _, w in items) or 1.0
    roll = rng.uniform(0, total)
    acc = 0.0
    for item, w in items:
        acc += w
        if roll <= acc:
            return item
    return items[-1][0]


def _pick_punch(rng: random.Random, fighter: FighterState) -> PunchChoice | None:
    """
    Choose a punch. With combat config: only golpe_1/golpe_2, paying costo_energia.
    Low energy → Jab only, or a reduced-effectiveness jab when Jab itself is too costly.
    Without config: legacy weighted catalog punches + small energy drain.
    """
    if not fighter.use_combat_config:
        punch = _weighted_pick(rng, _punch_weights(fighter))
        return PunchChoice(
            key=punch,
            nombre=punch,
            energy_cost=1.2 + rng.random(),
        )

    affordable = [
        p for p in fighter.preferred_punches if p.costo_energia <= fighter.energy
    ]
    if affordable:
        weights = [
            (p, float(p.daño_base) + float(p.velocidad_ejecucion) * 2.0)
            for p in affordable
        ]
        chosen: PreferredPunch = _weighted_pick(rng, weights)
        return PunchChoice(
            key=chosen.key,
            nombre=chosen.nombre,
            energy_cost=float(chosen.costo_energia),
            daño_base=chosen.daño_base,
            probabilidad_acierto=chosen.probabilidad_acierto,
        )

    jab = _jab_fallback_punch()
    if jab.costo_energia <= fighter.energy:
        return PunchChoice(
            key=jab.key,
            nombre=jab.nombre,
            energy_cost=float(jab.costo_energia),
            daño_base=jab.daño_base,
            probabilidad_acierto=jab.probabilidad_acierto,
        )

    if fighter.energy <= 0.0:
        return None

    # Exhausted: weak jab that drains remaining energy.
    return PunchChoice(
        key=jab.key,
        nombre=jab.nombre,
        energy_cost=fighter.energy,
        daño_base=jab.daño_base,
        probabilidad_acierto=jab.probabilidad_acierto,
        reduced=True,
    )


def _punch_power(choice: PunchChoice, fighter: FighterState) -> float:
    if choice.daño_base is not None:
        base = choice.daño_base * 0.4
    else:
        base = LEGACY_PUNCH_POWER.get(choice.key, 6.0)
    skill = fighter.skills.get(choice.key, int(round(fighter.effective_daño)) or 20) / 100
    power = base * (0.55 + 0.45 * skill) * (0.7 + 0.3 * fighter.fuerza / 100)
    if choice.reduced:
        power *= LOW_ENERGY_POWER_FACTOR
    return power


def _configs_for_match(match: Match) -> dict[int, ConfiguracionCombate]:
    return {
        c.boxeador_id: c
        for c in ConfiguracionCombate.objects.filter(combate=match)
        .select_related(
            "guardia_elegida",
            "postura_elegida",
            "golpe_1",
            "golpe_2",
        )
    }


def simulate_bout(
    *,
    boxer_a: Boxer,
    boxer_b: Boxer,
    rounds: int,
    seed: str,
    instructions_a: list | None = None,
    instructions_b: list | None = None,
    match_type: str = MatchType.AMISTOSO,
    config_a: ConfiguracionCombate | None = None,
    config_b: ConfiguracionCombate | None = None,
) -> SimResult:
    """
    Pure simulation: skill-weighted punches + controlled randomness.

    When ``config_a`` / ``config_b`` are set, guard/stance % mods apply and
    only ``golpe_1`` / ``golpe_2`` are thrown (with energy costs).

    Same seed → same result (deterministic).
    """
    rng = random.Random(seed)
    a = _fighter_from_boxer(boxer_a, list(instructions_a or []), config_a)
    b = _fighter_from_boxer(boxer_b, list(instructions_b or []), config_b)
    rating_a = overall_rating(
        boxer_a,
        daño=a.effective_daño,
        velocidad=a.velocidad,
        defensa=a.effective_defensa,
    )
    rating_b = overall_rating(
        boxer_b,
        daño=b.effective_daño,
        velocidad=b.velocidad,
        defensa=b.effective_defensa,
    )
    rating_gap = rating_a - rating_b

    round_log: list[dict[str, Any]] = []
    result_method = ResultMethod.DECISION
    winner_id: int | None = None
    finished_early = False

    for rnd in range(1, rounds + 1):
        events: list[dict[str, Any]] = []
        round_damage = {a.boxer_id: 0.0, b.boxer_id: 0.0}
        kd_this_round = {a.boxer_id: 0, b.boxer_id: 0}
        # Standing bar starts from residual floor each round (sim-core aligned).
        for f in (a, b):
            f.fight_residual = clamp_fight_residual(
                f.fight_residual, f.standing_threshold
            )
            f.round_standing_damage = f.fight_residual
        exchanges = 10 + int((a.velocidad + b.velocidad) / 50) + rng.randint(0, 3)

        for _ in range(exchanges):
            init_a = (
                a.velocidad
                + rating_gap * 0.15
                + rng.uniform(-12, 12)
                - (a.max_energy - a.energy) * 0.08
            )
            init_b = (
                b.velocidad
                - rating_gap * 0.15
                + rng.uniform(-12, 12)
                - (b.max_energy - b.energy) * 0.08
            )
            attacker, defender = (a, b) if init_a >= init_b else (b, a)

            choice = _pick_punch(rng, attacker)
            if choice is None:
                events.append(
                    {
                        "type": "fatigue",
                        "attacker_id": attacker.boxer_id,
                        "text": f"{attacker.name} está exhausto y baja el ritmo.",
                    }
                )
                continue

            # Legacy path: keep a small floor so exhausted fighters skip often.
            if not attacker.use_combat_config and attacker.energy < 5:
                events.append(
                    {
                        "type": "fatigue",
                        "attacker_id": attacker.boxer_id,
                        "text": f"{attacker.name} está exhausto y baja el ritmo.",
                    }
                )
                continue

            punch = choice.key
            attacker.punches_thrown += 1
            attacker.energy = max(0.0, attacker.energy - choice.energy_cost)

            if choice.probabilidad_acierto is not None:
                hit_chance = (
                    choice.probabilidad_acierto * 0.55
                    + (attacker.offense - defender.defense) / 220
                    + (attacker.energy - defender.energy) / 400
                    + rng.uniform(-0.08, 0.08)
                )
            else:
                hit_chance = (
                    0.42
                    + (attacker.offense - defender.defense) / 220
                    + (attacker.energy - defender.energy) / 400
                    + rng.uniform(-0.08, 0.08)
                )
            if choice.reduced:
                hit_chance *= 0.75
            hit_chance = max(0.18, min(0.82, hit_chance))

            if rng.random() > hit_chance:
                events.append(
                    {
                        "type": "miss",
                        "attacker_id": attacker.boxer_id,
                        "defender_id": defender.boxer_id,
                        "punch": punch,
                        "punch_nombre": choice.nombre,
                        "reduced": choice.reduced,
                        "text": f"{attacker.name} falla un {choice.nombre}.",
                    }
                )
                defender.energy = max(0.0, defender.energy - 0.4)
                continue

            power = _punch_power(choice, attacker)
            mitigation = 0.55 + defender.defense / 250 + defender.chin / 400
            damage = max(1.0, power / mitigation * (0.85 + rng.uniform(0, 0.3)))
            damage *= 0.75 + 0.25 * (attacker.energy / max(attacker.max_energy, 1))

            defender.hp = max(0.0, defender.hp - damage)
            defender.energy = max(0.0, defender.energy - damage * 0.15)
            attacker.punches_landed += 1
            attacker.damage_dealt += damage
            round_damage[attacker.boxer_id] += damage

            # Accumulate standing-room damage (bar depletes toward knockdown).
            defender.round_standing_damage = max(
                defender.round_standing_damage, defender.fight_residual
            ) + damage

            stand_a = standing_snapshot(a)
            stand_b = standing_snapshot(b)
            event: dict[str, Any] = {
                "type": "hit",
                "attacker_id": attacker.boxer_id,
                "defender_id": defender.boxer_id,
                "punch": punch,
                "punch_nombre": choice.nombre,
                "reduced": choice.reduced,
                "damage": round(damage, 1),
                "text": f"{attacker.name} conecta un {choice.nombre} ({damage:.1f}).",
                "hp_a": round(a.hp, 1),
                "hp_b": round(b.hp, 1),
                "energy_a": round(a.energy, 1),
                "energy_b": round(b.energy, 1),
                "standing_a": stand_a,
                "standing_b": stand_b,
            }

            # Knockdown when standing room hits 0, or HP is gone.
            standing_kd = defender.round_standing_damage >= defender.standing_threshold
            if defender.hp <= 0 or standing_kd:
                defender.knockdowns += 1
                kd_this_round[attacker.boxer_id] += 1
                event["type"] = "knockdown"
                event["text"] = (
                    f"¡{defender.name} cae ante un {choice.nombre} de {attacker.name}!"
                )
                # Partial consume + permanent residual (sim-core aligned).
                defender.round_standing_damage = max(
                    0.0, defender.round_standing_damage - defender.standing_threshold
                )
                defender.fight_residual = clamp_fight_residual(
                    defender.fight_residual + STANDING_RESIDUAL_PER_KD,
                    defender.standing_threshold,
                )
                defender.getup_penalty += STANDING_RESIDUAL_GETUP_PENALTY
                defender.round_standing_damage = max(
                    defender.round_standing_damage, defender.fight_residual
                )
                event["standing_a"] = standing_snapshot(a)
                event["standing_b"] = standing_snapshot(b)

                events.append(event)

                if defender.hp <= 0 or defender.knockdowns >= 3:
                    winner_id = attacker.boxer_id
                    result_method = (
                        ResultMethod.KO if defender.hp <= 0 else ResultMethod.TKO
                    )
                    finished_early = True
                    events.append(
                        {
                            "type": "stoppage",
                            "winner_id": winner_id,
                            "method": result_method,
                            "text": (
                                f"El árbitro detiene el combate. "
                                f"{'KO' if result_method == ResultMethod.KO else 'TKO'} "
                                f"para {attacker.name}."
                            ),
                            "standing_a": standing_snapshot(a),
                            "standing_b": standing_snapshot(b),
                        }
                    )
                    break

                # Getup: refill bar down to residual floor; harder with wear.
                getup_chance = max(0.15, 0.85 - defender.getup_penalty)
                got_up = rng.random() < getup_chance
                if got_up:
                    defender.hp = min(
                        defender.max_hp * 0.28, defender.hp + rng.uniform(2, 6)
                    )
                    defender.energy = max(5.0, defender.energy * 0.7)
                    defender.round_standing_damage = defender.fight_residual
                    events.append(
                        {
                            "type": "getup",
                            "fighter_id": defender.boxer_id,
                            "text": (
                                f"{defender.name} se levanta "
                                f"{'con firmeza' if getup_chance > 0.7 else 'con dificultad'}."
                            ),
                            "standing_a": standing_snapshot(a),
                            "standing_b": standing_snapshot(b),
                            "hp_a": round(a.hp, 1),
                            "hp_b": round(b.hp, 1),
                            "energy_a": round(a.energy, 1),
                            "energy_b": round(b.energy, 1),
                        }
                    )
                else:
                    winner_id = attacker.boxer_id
                    result_method = ResultMethod.KO
                    finished_early = True
                    events.append(
                        {
                            "type": "stoppage",
                            "winner_id": winner_id,
                            "method": result_method,
                            "text": (
                                f"{defender.name} no responde a la cuenta. "
                                f"¡KO para {attacker.name}!"
                            ),
                            "standing_a": standing_snapshot(a),
                            "standing_b": standing_snapshot(b),
                        }
                    )
                    break
                continue

            events.append(event)

        for f in (a, b):
            f.energy = min(f.max_energy, f.energy + 8 + rng.uniform(0, 4))
            f.hp = min(f.max_hp, f.hp + 1.5)

        score_a = round_damage[a.boxer_id] + kd_this_round[a.boxer_id] * 8
        score_b = round_damage[b.boxer_id] + kd_this_round[b.boxer_id] * 8
        if score_a > score_b:
            a.rounds_won += 1
            round_winner = a.boxer_id
        elif score_b > score_a:
            b.rounds_won += 1
            round_winner = b.boxer_id
        elif rng.random() < 0.5 + rating_gap / 400:
            a.rounds_won += 1
            round_winner = a.boxer_id
        else:
            b.rounds_won += 1
            round_winner = b.boxer_id

        round_log.append(
            {
                "round": rnd,
                "events": events,
                "round_winner_id": round_winner,
                "damage": {
                    str(a.boxer_id): round(round_damage[a.boxer_id], 1),
                    str(b.boxer_id): round(round_damage[b.boxer_id], 1),
                },
                "snapshot": {"a": a.snapshot(), "b": b.snapshot()},
            }
        )

        if finished_early:
            break

    rounds_completed = len(round_log)
    if not finished_early:
        if a.rounds_won > b.rounds_won:
            winner_id = a.boxer_id
            result_method = ResultMethod.DECISION
        elif b.rounds_won > a.rounds_won:
            winner_id = b.boxer_id
            result_method = ResultMethod.DECISION
        else:
            roll = rng.random()
            if roll < 0.08:
                winner_id = None
                result_method = ResultMethod.DRAW
            elif (rating_a + rng.uniform(-5, 5)) >= (rating_b + rng.uniform(-5, 5)):
                winner_id = a.boxer_id
                result_method = ResultMethod.DECISION
            else:
                winner_id = b.boxer_id
                result_method = ResultMethod.DECISION

    fight_stats = {
        "seed": seed,
        "match_type": match_type,
        "a": a.snapshot(),
        "b": b.snapshot(),
        "rating_a": round(rating_a, 2),
        "rating_b": round(rating_b, 2),
        "technique_catalog_slugs": [t["slug"] for t in TECHNIQUE_CATALOG],
        "combo_catalog_slugs": [c["slug"] for c in COMBO_CATALOG],
        "combat_config": {
            "a": bool(config_a),
            "b": bool(config_b),
        },
        "standing": {
            "a": {
                "threshold": round(a.standing_threshold, 1),
                "residual": round(a.fight_residual, 1),
            },
            "b": {
                "threshold": round(b.standing_threshold, 1),
                "residual": round(b.fight_residual, 1),
            },
        },
    }

    return SimResult(
        winner_id=winner_id,
        result_method=result_method,
        score_a=a.rounds_won,
        score_b=b.rounds_won,
        rounds_completed=rounds_completed,
        round_log=round_log,
        fight_stats=fight_stats,
        seed=seed,
    )


def _apply_post_fight(
    *,
    boxer: Boxer,
    outcome: str,
    match_type: str,
    snap: dict[str, Any],
) -> None:
    """Update W/L/D + health/energy/moral/popularity from a fight snapshot."""
    if outcome == "win":
        boxer.victorias += 1
        boxer.moral = clamp_stat(boxer.moral + WIN_MORAL)
        pop_delta = WIN_POP.get(match_type, 1)
        boxer.popularidad = clamp_stat(boxer.popularidad + pop_delta)
        gym: Gym = boxer.gym
        gym.popularidad = clamp_stat(gym.popularidad + pop_delta)
        gym.save(update_fields=["popularidad"])
    elif outcome == "loss":
        boxer.derrotas += 1
        boxer.moral = clamp_stat(boxer.moral + LOSS_MORAL)
        boxer.popularidad = clamp_stat(
            boxer.popularidad + LOSS_POP.get(match_type, 0)
        )
    else:
        boxer.empates += 1
        boxer.moral = clamp_stat(boxer.moral + DRAW_MORAL)

    max_hp = float(snap.get("max_hp") or 100) or 100.0
    max_energy = float(snap.get("max_energy") or 100) or 100.0
    hp_ratio = float(snap.get("hp") or 0) / max_hp
    energy_ratio = float(snap.get("energy") or 0) / max_energy

    boxer.salud = clamp_stat(int(20 + hp_ratio * 75))
    boxer.energia = clamp_stat(int(10 + energy_ratio * 55))

    if hp_ratio < 0.12 or boxer.salud <= 25:
        boxer.estado = ActivityState.INJURED
    else:
        boxer.estado = ActivityState.RESTING

    boxer.save()


@transaction.atomic
def simulate_and_complete(
    match: Match,
    *,
    seed: str | None = None,
) -> Match:
    """
    Run the simulation, persist logs/stats, update boxers, and credit Chauch.
    Refuses if the match is already completed.
    """
    match = Match.objects.select_related(
        "boxer_a",
        "boxer_a__gym",
        "boxer_a__gym__manager",
        "boxer_b",
        "boxer_b__gym",
        "boxer_b__gym__manager",
    ).get(pk=match.pk)

    if match.status == MatchStatus.COMPLETED:
        raise ValidationError("Este combate ya está completado.")

    resolved_seed = derive_seed(match, seed)
    configs = _configs_for_match(match)
    result = simulate_bout(
        boxer_a=match.boxer_a,
        boxer_b=match.boxer_b,
        rounds=match.rounds_scheduled,
        seed=resolved_seed,
        instructions_a=match.instructions_a,
        instructions_b=match.instructions_b,
        match_type=match.match_type,
        config_a=configs.get(match.boxer_a_id),
        config_b=configs.get(match.boxer_b_id),
    )

    match.simulation_seed = resolved_seed
    match.round_log = result.round_log
    match.fight_stats = result.fight_stats
    match.score_a = result.score_a
    match.score_b = result.score_b
    match.rounds_completed = result.rounds_completed
    match.result_method = result.result_method
    match.winner_id = result.winner_id
    match.mark_completed()

    if result.result_method == ResultMethod.DRAW:
        outcome_a = outcome_b = "draw"
    elif result.winner_id == match.boxer_a_id:
        outcome_a, outcome_b = "win", "loss"
    else:
        outcome_a, outcome_b = "loss", "win"

    boxer_a = Boxer.objects.select_related("gym", "gym__manager").get(pk=match.boxer_a_id)
    boxer_b = Boxer.objects.select_related("gym", "gym__manager").get(pk=match.boxer_b_id)
    _apply_post_fight(
        boxer=boxer_a,
        outcome=outcome_a,
        match_type=match.match_type,
        snap=result.fight_stats["a"],
    )
    _apply_post_fight(
        boxer=boxer_b,
        outcome=outcome_b,
        match_type=match.match_type,
        snap=result.fight_stats["b"],
    )

    chauch_total = Decimal("0.00")
    if result.winner_id:
        winner = boxer_a if result.winner_id == boxer_a.pk else boxer_b
        # Refresh manager after possible prior ledger ops.
        winner = Boxer.objects.select_related("gym", "gym__manager").get(pk=winner.pk)
        payout = WIN_PAYOUT.get(match.match_type, DEFAULT_FIGHT_WIN_PRIZE)
        credit_fight_win(
            manager=winner.gym.manager,
            gym=winner.gym,
            boxer=winner,
            amount=payout,
            match_ref=f"fight_win:match:{match.pk}",
            description=(
                f"Victoria {match.get_match_type_display()} — "
                f"{winner.display_name} (+{payout} Chauch)"
            ),
        )
        chauch_total += payout
        if match.match_type == MatchType.TITULO:
            credit_prize(
                manager=winner.gym.manager,
                gym=winner.gym,
                amount=TITLE_PRIZE_BONUS,
                prize_ref=f"prize:match:{match.pk}",
                description=(
                    f"Premio de título — {winner.display_name} "
                    f"(+{TITLE_PRIZE_BONUS} Chauch)"
                ),
            )
            chauch_total += TITLE_PRIZE_BONUS

    match.chauch_awarded = chauch_total
    match.save()
    return match


def upcoming_for_manager(manager, *, limit: int = 10):
    return (
        Match.objects.filter(
            Q(boxer_a__gym__manager=manager) | Q(boxer_b__gym__manager=manager),
            status=MatchStatus.PENDING,
        )
        .select_related("boxer_a", "boxer_b", "boxer_a__gym", "boxer_b__gym")
        .order_by("scheduled_date")[:limit]
    )


def history_for_boxer(boxer: Boxer, *, limit: int = 20):
    return (
        Match.objects.filter(Q(boxer_a=boxer) | Q(boxer_b=boxer))
        .select_related("boxer_a", "boxer_b", "winner")
        .order_by("-scheduled_date", "-completed_at")[:limit]
    )
