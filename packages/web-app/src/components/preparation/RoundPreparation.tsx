import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { usePreparation } from "../../hooks/usePreparation";
import { usePreparationStore } from "../../stores/preparationStore";

const STANCES = [
  { id: "orthodox", label: "Orthodox" },
  { id: "southpaw", label: "Southpaw" },
  { id: "peekaboo", label: "Peek-a-boo" },
];

const GUARDS = [
  { id: "alta", label: "Alta" },
  { id: "media", label: "Media" },
  { id: "baja", label: "Baja" },
  { id: "flexible", label: "Flexible" },
];

const ACTIONS = [
  { id: "jab", label: "Jab", tier: "basic" as const },
  { id: "cross", label: "Cross", tier: "basic" as const },
  { id: "hook", label: "Gancho", tier: "basic" as const },
  { id: "uppercut", label: "Uppercut", tier: "basic" as const },
  { id: "directo", label: "Directo", tier: "basic" as const },
  { id: "gancho", label: "Gancho izq.", tier: "basic" as const },
  { id: "overhand", label: "Overhand", tier: "intermediate" as const },
  { id: "esquiva", label: "Esquiva", tier: "basic" as const },
  { id: "guardia", label: "Guardia", tier: "basic" as const },
];

type Props = {
  onConfirm?: (plan: RoundPlan) => void;
  skills?: Record<string, number>;
  fuerza?: number;
};

/** Mobile round prep: stance/guard scroll + 3 slots (ÉPICA 8 B.5). */
export function RoundPreparation({
  onConfirm,
  skills = { jab: 40, cross: 35, hook: 30, uppercut: 25, directo: 40, gancho: 30 },
  fuerza = 55,
}: Props) {
  const {
    plan,
    modalOpen,
    activeSlot,
    selectStance,
    selectGuard,
    openSlotModal,
    closeModal,
    assignSlot,
    confirm,
  } = usePreparation(onConfirm);

  const rivalName = usePreparationStore((s) => s.rivalName);
  const rivalStyle = usePreparationStore((s) => s.rivalStyle);
  const actionFilter = usePreparationStore((s) => s.actionFilter);
  const search = usePreparationStore((s) => s.search);
  const setActionFilter = usePreparationStore((s) => s.setActionFilter);
  const setSearch = usePreparationStore((s) => s.setSearch);
  const round = usePreparationStore((s) => s.round);

  const profile = createFighterProfile({
    skills,
    baseStats: { fuerza, agilidad: 50, vitalidad: 50 },
  });

  const slotValue = (n: 1 | 2 | 3) =>
    n === 1 ? plan.slot1 : n === 2 ? plan.slot2 : plan.slot3;

  const filtered = ACTIONS.filter((a) => {
    if (actionFilter !== "all" && a.tier !== actionFilter) return false;
    if (search && !a.label.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <section className="flex flex-col gap-4 pb-24" data-testid="round-preparation">
      <header>
        <h1 className="font-display text-2xl">Preparación — Asalto {round}</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Rival: <span className="text-white">{rivalName}</span> · {rivalStyle}
        </p>
      </header>

      <div>
        <h2 className="mb-2 text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Postura
        </h2>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {STANCES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`touch-target shrink-0 rounded-md px-4 py-3 text-sm font-semibold ${plan.postura === s.id ? "bg-brand text-white" : "bg-white/10"}`}
              onClick={() => selectStance(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Guardia
        </h2>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {GUARDS.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`touch-target shrink-0 rounded-md px-4 py-3 text-sm font-semibold ${plan.guardia === g.id ? "bg-brand text-white" : "bg-white/10"}`}
              onClick={() => selectGuard(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Golpes (3 slots)
        </h2>
        <div className="flex justify-between gap-3">
          {([1, 2, 3] as const).map((n) => (
            <button
              key={n}
              type="button"
              className="flex h-[120px] w-[120px] flex-col items-center justify-center rounded-lg border border-white/15 bg-white/5 text-sm font-semibold active:bg-white/10"
              onClick={() => openSlotModal(n)}
              aria-label={`Elegir golpe slot ${n}`}
            >
              <span className="text-[var(--color-muted)]">Slot {n}</span>
              <span className="mt-2 font-display text-base capitalize">
                {slotValue(n) ?? "—"}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="fixed bottom-nav left-0 right-0 z-30 border-t border-white/10 bg-[var(--color-surface)] p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <Button
          className="h-16 w-full !min-h-[64px] text-base"
          onClick={confirm}
        >
          Confirmar plan
        </Button>
      </div>

      <Modal
        open={modalOpen}
        title={activeSlot ? `Slot ${activeSlot}` : "Golpes"}
        onClose={closeModal}
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {[
            ["all", "Todos"],
            ["basic", "Básicos"],
            ["intermediate", "Intermedios"],
          ].map(([id, label]) => (
            <Button
              key={id}
              variant={actionFilter === id ? "primary" : "secondary"}
              className="!min-h-touch text-xs"
              onClick={() => setActionFilter(id)}
            >
              {label}
            </Button>
          ))}
        </div>
        <label className="mb-3 block text-sm">
          Buscar
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mt-1 min-h-touch w-full rounded-md border border-white/20 bg-black/30 px-3 text-base"
            placeholder="Nombre del golpe…"
          />
        </label>
        <ul className="flex flex-col gap-2">
          {filtered.map((a) => {
            const unlock = DEFAULT_SKILL_CONFIG.actions[a.id]
              ? isActionUnlocked(a.id, profile, DEFAULT_SKILL_CONFIG)
              : { status: "learned" as const, unlocked: true, reason: null };
            const locked = unlock.status === "locked";
            const notLearned = unlock.status === "notLearned";
            return (
              <li key={a.id}>
                <button
                  type="button"
                  disabled={locked}
                  className="flex min-h-touch w-full items-center justify-between rounded-md bg-white/5 px-3 py-3 text-left disabled:opacity-40"
                  onClick={() => !locked && !notLearned && assignSlot(a.id)}
                >
                  <span>
                    <span className="font-semibold">{a.label}</span>
                    {(locked || notLearned) && (
                      <span className="mt-0.5 block text-xs text-amber-300">
                        {unlock.reason ?? "No disponible"}
                      </span>
                    )}
                  </span>
                  <span className="text-xs uppercase text-[var(--color-muted)]">
                    {unlock.status}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </section>
  );
}
