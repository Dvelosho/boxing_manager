import {
  guardVsStyleRelation,
  recommendedGuardsAgainst,
} from "@boxing-manager/sim-core/guardStyleMatchups";
import type { RoundPlan } from "@boxing-manager/sim-core/types";

export const TACTIC_TONES: Record<
  string,
  { border: string; background: string; label: string }
> = {
  ofensiva: {
    border: "#f87171",
    background: "rgba(239, 68, 68, 0.2)",
    label: "Ofensiva",
  },
  normal: {
    border: "#38bdf8",
    background: "rgba(56, 189, 248, 0.18)",
    label: "Normal",
  },
  defensiva: {
    border: "#34d399",
    background: "rgba(52, 211, 153, 0.18)",
    label: "Defensiva",
  },
};

export const GUARD_TONES: Record<string, { border: string; background: string }> = {
  alta: { border: "#60a5fa", background: "rgba(96, 165, 250, 0.18)" },
  philly_shell: { border: "#fbbf24", background: "rgba(251, 191, 36, 0.16)" },
  peek_a_boo: { border: "#fb7185", background: "rgba(251, 113, 133, 0.16)" },
  cruzada: { border: "#c084fc", background: "rgba(192, 132, 252, 0.16)" },
};

const GUARD_NAMES: Record<string, string> = {
  alta: "Alta",
  philly_shell: "Philly Shell",
  peek_a_boo: "Peek-a-Boo",
  cruzada: "Cruzada",
};

/** Catalog covers: alta, peek-a-boo and cruzada protect the head; Philly Shell also covers the body. */
const GUARD_COVER: Record<string, { head: boolean; body: boolean }> = {
  alta: { head: true, body: false },
  philly_shell: { head: true, body: true },
  peek_a_boo: { head: true, body: false },
  cruzada: { head: true, body: false },
};

const STYLE_NAMES: Record<string, string> = {
  estilista: "estilista",
  fajador: "fajador",
  contragolpeador: "contragolpeador",
  presionador: "presionador",
  movil: "móvil",
};

function tacticName(tactic: RoundPlan["tactica"] | string | undefined): string {
  return TACTIC_TONES[tactic ?? "normal"]?.label ?? "Normal";
}

export function TacticCycleGuide({
  rivalTactic,
}: {
  rivalTactic?: RoundPlan["tactica"] | string | null;
}) {
  const rival = rivalTactic ? TACTIC_TONES[rivalTactic] : null;
  return (
    <aside
      className="rounded-md border border-white/10 bg-black/20 p-3"
      data-testid="tutorial-tactic-guide"
    >
      <p className="text-sm font-semibold">Cómo se gana con la táctica</p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        Cada color es una táctica. El texto dice a cuál le gana.
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {(
          [
            ["ofensiva", "normal"],
            ["normal", "defensiva"],
            ["defensiva", "ofensiva"],
          ] as const
        ).map(([winner, loser]) => (
          <div key={winner} className="flex items-center gap-2 text-xs">
            <TacticChip id={winner} />
            <span className="text-[var(--color-muted)]">le gana a</span>
            <TacticChip id={loser} />
          </div>
        ))}
      </div>
      {rival && rivalTactic ? (
        <p className="mt-3 text-sm" data-testid="tutorial-rival-tactic">
          En este round el rival usa{" "}
          <span style={{ color: rival.border }}>{tacticName(rivalTactic)}</span>.
          Elige la táctica que le gana.
        </p>
      ) : null}
    </aside>
  );
}

function TacticChip({ id }: { id: string }) {
  const tone = TACTIC_TONES[id]!;
  return (
    <span
      className="rounded-full border px-2 py-0.5 font-semibold"
      style={{
        borderColor: tone.border,
        background: tone.background,
        color: tone.border,
      }}
    >
      {tone.label}
    </span>
  );
}

export function GuardLessonGuide({
  rivalStyle,
  learnedGuards,
}: {
  rivalStyle: string;
  learnedGuards: readonly string[];
}) {
  const recommended = recommendedGuardsAgainst(rivalStyle).filter((id) =>
    learnedGuards.includes(id),
  );
  const style = STYLE_NAMES[rivalStyle] ?? rivalStyle;
  return (
    <aside
      className="rounded-md border border-white/10 bg-black/20 p-3"
      data-testid="tutorial-guard-guide"
    >
      <p className="text-sm font-semibold">Cómo funciona la guardia</p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        La zona pintada es la que cubre esa guardia. Contra el estilo del rival,
        algunas aguantan mejor los golpes.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {learnedGuards.map((id) => {
          const tone = GUARD_TONES[id] ?? {
            border: "#a0a0b0",
            background: "rgba(255,255,255,0.06)",
          };
          const cover = GUARD_COVER[id] ?? { head: true, body: false };
          const relation = guardVsStyleRelation(id, rivalStyle);
          const relationLabel =
            relation === "advantage"
              ? "Ventaja"
              : relation === "disadvantage"
                ? "Desventaja"
                : "Neutra";
          return (
            <div
              key={id}
              className="rounded-md border p-2"
              style={{ borderColor: tone.border, background: tone.background }}
              data-testid={`tutorial-guard-card-${id}`}
            >
              <p className="text-xs font-semibold" style={{ color: tone.border }}>
                {GUARD_NAMES[id] ?? id}
              </p>
              <div className="mt-2 flex items-end justify-center gap-3">
                <CoverZone
                  label="Cabeza"
                  covered={cover.head}
                  color={tone.border}
                  shape="head"
                />
                <CoverZone
                  label="Cuerpo"
                  covered={cover.body}
                  color={tone.border}
                  shape="body"
                />
              </div>
              <p className="mt-2 text-[10px] text-[var(--color-muted)]">
                Contra {style}: {relationLabel}
              </p>
            </div>
          );
        })}
      </div>
      {recommended.length > 0 ? (
        <p className="mt-3 text-sm" data-testid="tutorial-guard-advantage">
          Contra un rival {style},{" "}
          {recommended.map((id) => GUARD_NAMES[id] ?? id).join(" o ")} tiene
          ventaja.
        </p>
      ) : (
        <p className="mt-3 text-sm" data-testid="tutorial-guard-advantage">
          Contra un rival {style}, ninguna de tus guardias tiene ventaja clara.
          Evita las que quedan en desventaja.
        </p>
      )}
    </aside>
  );
}

function CoverZone({
  label,
  covered,
  color,
  shape,
}: {
  label: string;
  covered: boolean;
  color: string;
  shape: "head" | "body";
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className={
          shape === "head"
            ? "h-7 w-7 rounded-full border-2"
            : "h-8 w-6 rounded-md border-2"
        }
        style={{
          borderColor: covered ? color : "rgba(255,255,255,0.25)",
          background: covered ? color : "transparent",
          opacity: covered ? 0.9 : 0.35,
        }}
        aria-hidden
      />
      <span className="text-[10px] text-[var(--color-muted)]">
        {covered ? label : `${label} libre`}
      </span>
    </div>
  );
}
