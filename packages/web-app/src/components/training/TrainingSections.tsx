import {
  ALL_GUARD_IDS,
  ALL_STANCE_IDS,
} from "@boxing-manager/sim-core/unlocks";
import type { FighterProfile } from "@boxing-manager/sim-core/types";
import {
  formatLevel,
  GUARD_LABELS,
  STANCE_LABELS,
  STAT_LABELS,
} from "../../data/trainingLabels";
import { SkillTreesPanel } from "./SkillTreesPanel";

export const TRAINING_SECTIONS = [
  { id: "stats", label: "Stats" },
  { id: "movimientos", label: "Movimientos" },
  { id: "postura", label: "Guardia/postura" },
] as const;

export type TrainingSectionId = (typeof TRAINING_SECTIONS)[number]["id"];

export function parseTrainingSection(
  value: string | null | undefined,
): TrainingSectionId {
  const match = TRAINING_SECTIONS.find((s) => s.id === value);
  return match?.id ?? "stats";
}

type Props = {
  section: TrainingSectionId;
  profile: FighterProfile;
  onSectionChange: (id: TrainingSectionId) => void;
};

function aptitudeLevel(
  profile: FighterProfile,
  kind: "stance" | "guard",
  id: string,
): number | null {
  const known =
    kind === "stance"
      ? profile.learnedStances.includes(id)
      : profile.learnedGuards.includes(id);
  if (!known) return null;
  const key = kind === "stance" ? `stance_${id}` : `guard_${id}`;
  return profile.aptitudes[key] ?? 0;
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
            Árboles ofensivos y defensivos. Entrená con saco, sparring o drills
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
      data-testid="training-section-body-postura"
      aria-labelledby="train-posture-section-title"
    >
      <h2 id="train-posture-section-title" className="font-display text-lg">
        Guardia/postura
      </h2>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        Sombra para posturas; sparring o drills para guardias.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Posturas
          </h3>
          <ul className="flex flex-col gap-2">
            {ALL_STANCE_IDS.map((id) => {
              const level = aptitudeLevel(profile, "stance", id);
              return (
                <li
                  key={id}
                  className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                    level === null
                      ? "border-white/10 bg-black/20 opacity-60"
                      : "border-white/15 bg-black/20"
                  }`}
                  data-testid={`stance-row-${id}`}
                >
                  <span className="font-semibold">
                    {STANCE_LABELS[id] ?? id}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[var(--color-muted)]">
                    {level === null
                      ? "Sin aprender"
                      : `${formatLevel(level)} / 100`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Guardias
          </h3>
          <ul className="flex flex-col gap-2">
            {ALL_GUARD_IDS.map((id) => {
              const level = aptitudeLevel(profile, "guard", id);
              return (
                <li
                  key={id}
                  className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                    level === null
                      ? "border-white/10 bg-black/20 opacity-60"
                      : "border-white/15 bg-black/20"
                  }`}
                  data-testid={`guard-row-${id}`}
                >
                  <span className="font-semibold">
                    {GUARD_LABELS[id] ?? id}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[var(--color-muted)]">
                    {level === null
                      ? "Sin aprender"
                      : `${formatLevel(level)} / 100`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
