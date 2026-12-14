import { FormEvent, useMemo, useState } from "react";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";
import { availableCombos, getCombo } from "@boxing-manager/sim-core/combos";
import { canPlaceActionInSlot } from "@boxing-manager/sim-core/preparation";
import type { RoundPlan, RoundPlanSlotKey } from "@boxing-manager/sim-core/types";
import {
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_KEYS,
  ROUND_PLAN_SLOT_KEYS,
} from "@boxing-manager/sim-core/types";
import { emptyRoundPlan } from "../../stores/preparationStore";
import {
  actionLabel,
  prepActionsByKind,
  type PrepActionOption,
} from "../../data/prepActions";
import {
  TACTIC_IDS,
  tacticLabel,
} from "@boxing-manager/sim-core/tactics";
import type { TacticId } from "@boxing-manager/sim-core/types";
import { GUARD_LABELS } from "../../data/trainingLabels";
import type { ManagerBoxer, MovePreset } from "../../data/types";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

const MAX_PRESETS = 3;

function newId(): string {
  return `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function cycle(options: string[], current: string, dir: 1 | -1): string {
  if (options.length === 0) return current;
  const i = Math.max(0, options.indexOf(current));
  const next = (i + dir + options.length) % options.length;
  return options[next]!;
}

function cycleTactic(current: TacticId, dir: 1 | -1): TacticId {
  return cycle([...TACTIC_IDS], current, dir) as TacticId;
}

type Props = { boxer: ManagerBoxer };

/** Profile editor: up to 3 named presets, one marked principal (prep-like UI). */
export function MovePresetsSection({ boxer }: Props) {
  const updateBoxer = useManagerStore((s) => s.updateBoxer);
  const presets = boxer.movePresets ?? [];
  const primaryId = boxer.primaryMovePresetId ?? null;

  const [editingId, setEditingId] = useState<string | null>(
    presets[0]?.id ?? null,
  );
  const [draftName, setDraftName] = useState(presets[0]?.name ?? "Plan A");
  const [draftPlan, setDraftPlan] = useState<RoundPlan>(
    presets[0]?.plan ??
      emptyRoundPlan("orthodox", boxer.learnedGuards[0] ?? "alta"),
  );
  const [slotModal, setSlotModal] = useState<number | null>(null);
  const [slotKind, setSlotKind] = useState<"offense" | "defense" | "combo" | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);

  const profile = useMemo(
    () =>
      createFighterProfile({
        skills: boxer.skills,
        baseStats: {
          fuerza: boxer.fuerza,
          agilidad: boxer.agilidad,
          vitalidad: boxer.vitalidad,
        },
        style: boxer.style,
        availableStyles: boxer.style ? [boxer.style] : [],
        learnedStances: boxer.learnedStances,
        learnedGuards: boxer.learnedGuards,
        combosSkill: boxer.combosSkill ?? 0,
        learnedCombos: boxer.learnedCombos ?? [],
      }),
    [boxer],
  );

  const available = (
    slotKind === "defense"
      ? prepActionsByKind("defense")
      : prepActionsByKind("offense")
  ).filter((a) => {
    if (DEFAULT_SKILL_CONFIG.actions[a.id]) {
      return (
        isActionUnlocked(a.id, profile, DEFAULT_SKILL_CONFIG).status ===
        "learned"
      );
    }
    return a.id in boxer.skills;
  });

  const unlockedCombos = availableCombos({
    skills: boxer.skills,
    combosSkill: boxer.combosSkill ?? 0,
    learnedCombos: boxer.learnedCombos ?? [],
    style: boxer.style,
  });

  function loadPreset(p: MovePreset) {
    setEditingId(p.id);
    setDraftName(p.name);
    setDraftPlan({ ...p.plan, postura: "orthodox" });
    setMessage(null);
  }

  function startNew() {
    if (presets.length >= MAX_PRESETS) {
      setMessage(`Máximo ${MAX_PRESETS} presets.`);
      return;
    }
    setEditingId(null);
    setDraftName(`Plan ${String.fromCharCode(65 + presets.length)}`);
    setDraftPlan(emptyRoundPlan("orthodox", boxer.learnedGuards[0] ?? "alta"));
    setMessage(null);
  }

  function assignSlot(actionId: string | null) {
    if (slotKind === "combo") {
      setDraftPlan({ ...draftPlan, combo: actionId });
      setSlotModal(null);
      setSlotKind(null);
      return;
    }
    if (slotModal == null) return;
    const key = ROUND_PLAN_SLOT_KEYS[slotModal - 1] as RoundPlanSlotKey;
    if (!canPlaceActionInSlot(draftPlan, key, actionId)) return;
    setDraftPlan({ ...draftPlan, [key]: actionId });
    setSlotModal(null);
    setSlotKind(null);
  }

  function clearSlots() {
    const next = { ...draftPlan, combo: null };
    for (const key of ROUND_PLAN_SLOT_KEYS) next[key] = null;
    setDraftPlan(next);
  }

  function buildPreset(id: string, name: string): MovePreset {
    const plan: RoundPlan = { ...draftPlan, postura: "orthodox" };
    const previous = presets.find((p) => p.id === id);
    if (!previous?.plansByRound) {
      return { id, name, plan };
    }
    const plansByRound: Record<string, RoundPlan> = {
      ...previous.plansByRound,
      "1": plan,
    };
    const custom = previous.customRounds ?? {};
    for (const key of Object.keys(plansByRound)) {
      if (key !== "1" && !custom[key]) {
        plansByRound[key] = {
          ...plansByRound[key]!,
          ...plan,
          postura: "orthodox",
        };
      }
    }
    return {
      id,
      name,
      plan,
      plansByRound,
      ...(Object.keys(custom).length > 0 ? { customRounds: custom } : {}),
    };
  }

  function save(e: FormEvent, asPrimary: boolean) {
    e.preventDefault();
    const name = draftName.trim() || "Sin nombre";
    const id = editingId ?? newId();
    const preset = buildPreset(id, name);
    let next = presets.filter((p) => p.id !== id);
    if (next.length >= MAX_PRESETS && !editingId) {
      setMessage(`Máximo ${MAX_PRESETS} presets.`);
      return;
    }
    next = [...next, preset].slice(0, MAX_PRESETS);
    const primary = asPrimary
      ? id
      : primaryId && next.some((p) => p.id === primaryId)
        ? primaryId
        : next[0]?.id ?? null;
    updateBoxer(boxer.id, {
      movePresets: next,
      primaryMovePresetId: primary,
    });
    setEditingId(id);
    setMessage(
      asPrimary
        ? `Guardado «${name}» como principal.`
        : `Preset «${name}» guardado.`,
    );
  }

  function removeCurrent() {
    if (!editingId) return;
    const next = presets.filter((p) => p.id !== editingId);
    const primary =
      primaryId === editingId ? (next[0]?.id ?? null) : primaryId;
    updateBoxer(boxer.id, {
      movePresets: next,
      primaryMovePresetId: primary,
    });
    if (next[0]) loadPreset(next[0]);
    else startNew();
  }

  const activeKey =
    slotModal != null
      ? (ROUND_PLAN_SLOT_KEYS[slotModal - 1] as RoundPlanSlotKey)
      : null;

  return (
    <section
      className="flex flex-col gap-4"
      data-testid="move-presets"
      aria-labelledby="presets-title"
    >
      <div>
        <h2 id="presets-title" className="font-display text-lg">
          Presets de movimientos
        </h2>
        <p className="text-xs text-[var(--color-muted)]">
          Hasta {MAX_PRESETS}. El principal se carga solo en la prep de pelea.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <Button
            key={p.id}
            variant={editingId === p.id ? "primary" : "secondary"}
            className="!min-h-touch text-xs"
            onClick={() => loadPreset(p)}
          >
            {p.name}
            {p.id === primaryId ? " ★" : ""}
          </Button>
        ))}
        <Button
          variant="secondary"
          className="!min-h-touch text-xs"
          onClick={startNew}
          disabled={presets.length >= MAX_PRESETS}
        >
          Nuevo
        </Button>
      </div>

      <form className="flex flex-col gap-3" onSubmit={(e) => save(e, false)}>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Nombre</span>
          <input
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            maxLength={40}
            data-testid="preset-name"
          />
        </label>

        <div className="flex items-center gap-2" data-testid="preset-tactic">
          <span className="w-16 shrink-0 text-xs uppercase text-[var(--color-muted)]">
            Táctica
          </span>
          <button
            type="button"
            className="touch-target rounded-md bg-white/5 px-3"
            onClick={() =>
              setDraftPlan({
                ...draftPlan,
                postura: "orthodox",
                tactica: cycleTactic(draftPlan.tactica ?? "normal", -1),
              })
            }
          >
            ‹
          </button>
          <span className="flex-1 text-center text-sm font-semibold">
            {tacticLabel(draftPlan.tactica ?? "normal")}
          </span>
          <button
            type="button"
            className="touch-target rounded-md bg-white/5 px-3"
            onClick={() =>
              setDraftPlan({
                ...draftPlan,
                postura: "orthodox",
                tactica: cycleTactic(draftPlan.tactica ?? "normal", 1),
              })
            }
          >
            ›
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-16 shrink-0 text-xs uppercase text-[var(--color-muted)]">
            Guardia
          </span>
          <button
            type="button"
            className="touch-target rounded-md bg-white/5 px-3"
            onClick={() =>
              setDraftPlan({
                ...draftPlan,
                guardia: cycle(boxer.learnedGuards, draftPlan.guardia, -1),
              })
            }
          >
            ‹
          </button>
          <span className="flex-1 text-center text-sm font-semibold">
            {GUARD_LABELS[draftPlan.guardia] ?? draftPlan.guardia}
          </span>
          <button
            type="button"
            className="touch-target rounded-md bg-white/5 px-3"
            onClick={() =>
              setDraftPlan({
                ...draftPlan,
                guardia: cycle(boxer.learnedGuards, draftPlan.guardia, 1),
              })
            }
          >
            ›
          </button>
        </div>

        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Ofensivos
        </p>
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          data-testid="preset-offense-slots"
        >
          {OFFENSE_SLOT_KEYS.map((key, i) => {
            const n = i + 1;
            const value = draftPlan[key];
            return (
              <button
                key={key}
                type="button"
                className="flex h-[72px] w-[64px] shrink-0 flex-col items-center justify-center rounded-md border border-white/15 bg-white/5 text-xs font-semibold"
                onClick={() => {
                  setSlotKind("offense");
                  setSlotModal(n);
                }}
              >
                <span className="text-[10px] text-[var(--color-muted)]">
                  O{n}
                </span>
                <span className="mt-1 max-w-full truncate px-1">
                  {value ? actionLabel(value) : "—"}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Defensivos
        </p>
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          data-testid="preset-defense-slots"
        >
          {DEFENSE_SLOT_KEYS.map((key, i) => {
            const n = i + 1;
            const slotNumber = 5 + i;
            const value = draftPlan[key];
            return (
              <button
                key={key}
                type="button"
                className="flex h-[72px] w-[64px] shrink-0 flex-col items-center justify-center rounded-md border border-white/15 bg-white/5 text-xs font-semibold"
                onClick={() => {
                  setSlotKind("defense");
                  setSlotModal(slotNumber);
                }}
              >
                <span className="text-[10px] text-[var(--color-muted)]">
                  D{n}
                </span>
                <span className="mt-1 max-w-full truncate px-1">
                  {value ? actionLabel(value) : "—"}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Combo
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1" data-testid="preset-combo-slot">
          <button
            type="button"
            className="flex h-[72px] min-w-[88px] shrink-0 flex-col items-center justify-center rounded-md border border-dashed border-amber-300/40 bg-amber-500/10 px-2 text-xs font-semibold"
            onClick={() => {
              setSlotKind("combo");
              setSlotModal(0);
            }}
          >
            <span className="text-[10px] text-amber-200/80">Combo</span>
            <span className="mt-1 max-w-full truncate px-1 text-[10px]">
              {draftPlan.combo
                ? (getCombo(draftPlan.combo)?.name ?? draftPlan.combo)
                : "—"}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="!min-h-touch text-sm">
            Guardar
          </Button>
          <Button
            type="button"
            className="!min-h-touch text-sm"
            onClick={() => {
              const name = draftName.trim() || "Sin nombre";
              const id = editingId ?? newId();
              const preset = buildPreset(id, name);
              let next = presets.filter((p) => p.id !== id);
              if (next.length >= MAX_PRESETS && !editingId) {
                setMessage(`Máximo ${MAX_PRESETS} presets.`);
                return;
              }
              next = [...next, preset].slice(0, MAX_PRESETS);
              updateBoxer(boxer.id, {
                movePresets: next,
                primaryMovePresetId: id,
              });
              setEditingId(id);
              setMessage(`Guardado «${name}» como principal.`);
            }}
            data-testid="save-primary-preset"
          >
            Guardar como principal
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="!min-h-touch text-sm"
            onClick={clearSlots}
          >
            Reiniciar a vacío
          </Button>
          {editingId && (
            <Button
              type="button"
              variant="secondary"
              className="!min-h-touch text-sm"
              onClick={removeCurrent}
            >
              Borrar
            </Button>
          )}
        </div>
        {message && (
          <p className="text-sm text-brand-light" role="status">
            {message}
          </p>
        )}
      </form>

      <Modal
        open={slotModal != null || slotKind === "combo"}
        title={
          slotKind === "combo"
            ? "Combo"
            : slotKind === "defense"
              ? "Defensa"
              : slotModal
                ? `Ofensa ${slotModal}`
                : "Golpes"
        }
        onClose={() => {
          setSlotModal(null);
          setSlotKind(null);
        }}
      >
        <ul className="flex flex-col gap-2">
          <li>
            <button
              type="button"
              className="flex min-h-touch w-full rounded-md bg-white/5 px-3 py-3 text-left font-semibold text-[var(--color-muted)]"
              onClick={() => assignSlot(null)}
            >
              Vaciar slot
            </button>
          </li>
          {slotKind === "combo"
            ? unlockedCombos.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="flex min-h-touch w-full flex-col items-start gap-0.5 rounded-md bg-white/5 px-3 py-3 text-left"
                    onClick={() => assignSlot(c.id)}
                  >
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-xs text-[var(--color-muted)]">
                      {c.punches.map(actionLabel).join(" → ")}
                    </span>
                  </button>
                </li>
              ))
            : available.map((a) => (
                <PresetPickRow
                  key={a.id}
                  action={a}
                  disabled={
                    activeKey != null &&
                    !canPlaceActionInSlot(draftPlan, activeKey, a.id)
                  }
                  onPick={() => assignSlot(a.id)}
                />
              ))}
        </ul>
      </Modal>
    </section>
  );
}

function PresetPickRow({
  action,
  disabled,
  onPick,
}: {
  action: PrepActionOption;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        className="flex min-h-touch w-full flex-col items-start gap-0.5 rounded-md bg-white/5 px-3 py-3 text-left disabled:opacity-40"
        onClick={onPick}
      >
        <span className="font-semibold">{action.label}</span>
        <span className="text-xs text-[var(--color-muted)]">{action.formula}</span>
      </button>
    </li>
  );
}
