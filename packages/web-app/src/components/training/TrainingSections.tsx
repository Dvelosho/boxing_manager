import { ALL_GUARD_IDS } from "@boxing-manager/sim-core/unlocks";
import type { FighterProfile } from "@boxing-manager/sim-core/types";
import {
  formatLevel,
  GUARD_LABELS,
  STAT_LABELS,
} from "../../data/trainingLabels";
import { useSessionCollapse } from "../../hooks/useSessionCollapse";
import { SkillTreesPanel } from "./SkillTreesPanel";

export const TRAINING_SECTIONS = [
  { id: "stats", label: "Stats" },
  { id: "movimientos", label: "Movimientos" },
  { id: "guardia", label: "Guardia" },
] as const;

export type TrainingSectionId = (typeof TRAINING_SECTIONS)[number]["id"];

/** Legacy query `?seccion=postura` maps to the Guardia tab. */
const SECTION_ALIASES: Record<string, TrainingSectionId> = {
  postura: "guardia",
};

export function parseTrainingSection(
  value: string | null | undefined,
): TrainingSectionId {
  if (!value) return "stats";
  const aliased = SECTION_ALIASES[value];
  if (aliased) return aliased;
  const match = TRAINING_SECTIONS.find((s) => s.id === value);
  return match?.id ?? "stats";
}

type Props = {
  section: TrainingSectionId;
  profile: FighterProfile;
};

function guardAptitudeLevel(
  profile: FighterProfile,
  id: string,
): number | null {
  if (!profile.learnedGuards.includes(id)) return null;
  return profile.aptitudes[`guard_${id}`] ?? 0;
}

export function TrainingSectionNav({
  section,
  onSectionChange,
}: {
  section: TrainingSectionId;
  onSectionChange: (id: TrainingSectionId) => void;
}) {
  return (
    <nav
      role="tablist"
      aria-label="Áreas de entrenamiento"
      className="grid grid-cols-3 gap-1 rounded-md border border-white/10 bg-white/5 p-1"
      data-testid="training-sections"
    >
      {TRAINING_SECTIONS.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={section === s.id}
          data-testid={`training-section-${s.id}`}
          className={`touch-target rounded px-1 text-xs font-semibold transition sm:text-sm ${
            section === s.id
              ? "bg-brand text-white"
              : "text-white/70 hover:bg-white/10"
          }`}
          onClick={() => onSectionChange(s.id)}
        >
          {s.label}
        </button>
      ))}
    </nav>
  );
}

function GuardsPanel({ profile }: { profile: FighterProfile }) {
  const { isCollapsed, toggle, setAll } = useSessionCollapse("profile-guards");
  const guardIds = ALL_GUARD_IDS.map((id) => `guard:${id}`);
  const allCollapsed = guardIds.length > 0 && guardIds.every(isCollapsed);

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" data-testid="guard-collapse-controls">
        <button
          type="button"
          className="touch-target rounded-md border border-white/15 bg-white/5 px-3 text-xs font-semibold"
          data-testid="collapse-all-guards"
          onClick={() => setAll(guardIds, !allCollapsed)}
        >
          {allCollapsed ? "Expandir todo" : "Minimizar todo"}
        </button>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
          Guardias
        </h3>
        <ul className="flex flex-col gap-2">
          {ALL_GUARD_IDS.map((id) => {
            const level = guardAptitudeLevel(profile, id);
            const collapseId = `guard:${id}`;
            const collapsed = isCollapsed(collapseId);
            return (
              <li
                key={id}
                className={`rounded-md border px-3 py-2 text-sm ${
                  level === null
                    ? "border-white/10 bg-black/20 opacity-60"
                    : "border-white/15 bg-black/20"
                }`}
                data-testid={`guard-row-${id}`}
                data-collapsed={collapsed ? "1" : "0"}
              >
                <button
                  type="button"
                  className="flex min-h-touch w-full items-center justify-between gap-2 text-left"
                  onClick={() => toggle(collapseId)}
                  aria-expanded={!collapsed}
                  data-testid={`collapse-guard-${id}`}
                >
                  <span className="font-semibold">
                    {GUARD_LABELS[id] ?? id}
                  </span>
                  <span className="flex items-center gap-2">
                    {!collapsed && (
                      <span className="font-mono text-xs tabular-nums text-[var(--color-muted)]">
                        {level === null
                          ? "Sin aprender"
                          : `${formatLevel(level)} / 100`}
                      </span>
                    )}
                    <span className="text-xs text-[var(--color-muted)]" aria-hidden>
                      {collapsed ? "▸" : "▾"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function TrainingSectionBody({ section, profile }: Props) {
  if (section === "stats") {
    return (
      <section
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="training-section-body-stats"
        aria-labelledby="train-stats-section-title"
      >
        <h2 id="train-stats-section-title" className="font-display text-lg">
          Stats
        </h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Pesas (fuerza), cuerda (agilidad) y cardio (vitalidad) en el plan de
          abajo.
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {(["fuerza", "agilidad", "vitalidad"] as const).map((k) => (
            <li
              key={k}
              className="flex items-center justify-between rounded-md border border-white/10 bg-black/20 px-3 py-2"
              data-testid={`stat-row-${k}`}
            >
              <span className="text-sm font-semibold">{STAT_LABELS[k]}</span>
              <span className="font-mono text-sm tabular-nums">
                {formatLevel(profile.baseStats[k])} / 100
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (section === "movimientos") {
    return (
      <section
        className="flex flex-col gap-3"
        data-testid="training-section-body-movimientos"
        aria-labelledby="train-moves-section-title"
      >
        <div>
          <h2 id="train-moves-section-title" className="font-display text-lg">
            Movimientos
          </h2>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Árboles ofensivos y defensivos. Entrena con saco, sparring o drills
            defensivos.
          </p>
        </div>
        <SkillTreesPanel skills={profile.skills} />
      </section>
    );
  }

  return (
    <section
      className="rounded-md border border-white/10 bg-white/5 p-3"
      data-testid="training-section-body-guardia"
      aria-labelledby="train-guard-section-title"
    >
      <h2 id="train-guard-section-title" className="font-display text-lg">
        Guardia
      </h2>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        Sparring o drills defensivos para subir guardias.
      </p>
      <GuardsPanel profile={profile} />
    </section>
  );
}
