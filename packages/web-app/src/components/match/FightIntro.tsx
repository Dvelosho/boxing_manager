import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../common/Button";

export type FightIntroBoxer = {
  name: string;
  nickname?: string;
  /** Ranking / circuit label if any. */
  ranking?: string | null;
  corner: "azul" | "roja";
  /** Face shown while the narrator presents this boxer. */
  portrait?: ReactNode;
};

type Props = {
  player: FightIntroBoxer;
  rival: FightIntroBoxer;
  eventLabel?: string;
  onDone: () => void;
};

type Phase = "ring" | "narrator-a" | "narrator-b" | "enter" | "done";

const PHASE_MS: Record<Exclude<Phase, "done">, number> = {
  ring: 1400,
  "narrator-a": 2200,
  "narrator-b": 2200,
  enter: 1600,
};

function presentLine(b: FightIntroBoxer): string {
  const nick = b.nickname?.trim() ? ` «${b.nickname.trim()}»` : "";
  const rank = b.ranking?.trim() ? `, ${b.ranking.trim()}` : "";
  return `${b.name}${nick}${rank}. Esquina ${b.corner}.`;
}

/**
 * Pre-fight walkout: distant ring → narrator presents both corners → enter → fight.
 * Always skippable.
 */
export function FightIntro({ player, rival, eventLabel, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>("ring");

  useEffect(() => {
    if (phase === "done") {
      onDone();
      return;
    }
    const ms = PHASE_MS[phase];
    const t = window.setTimeout(() => {
      setPhase((p) => {
        if (p === "ring") return "narrator-a";
        if (p === "narrator-a") return "narrator-b";
        if (p === "narrator-b") return "enter";
        return "done";
      });
    }, ms);
    return () => window.clearTimeout(t);
  }, [phase, onDone]);

  const line =
    phase === "narrator-a"
      ? presentLine(player)
      : phase === "narrator-b"
        ? presentLine(rival)
        : phase === "enter"
          ? "Los boxeadores entran al ring…"
          : eventLabel
            ? `El ring se prepara para ${eventLabel}.`
            : "Vista lejana del ring. El público espera.";

  const presented =
    phase === "narrator-a" ? player : phase === "narrator-b" ? rival : null;

  return (
    <section
      className="relative flex min-h-[70vh] flex-col overflow-hidden rounded-md border border-white/10 bg-[#0a0c12]"
      data-testid="fight-intro"
      aria-live="polite"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-90"
        aria-hidden
        style={{
          background:
            phase === "ring" || phase === "enter"
              ? "radial-gradient(ellipse at 50% 70%, rgba(180,40,40,0.35), transparent 55%), radial-gradient(ellipse at 50% 40%, rgba(255,220,140,0.12), transparent 45%), linear-gradient(180deg, #10131c 0%, #07080c 100%)"
              : "linear-gradient(180deg, #12151f 0%, #08090e 100%)",
        }}
      />
      {/* Distant ring silhouette */}
      <div
        className={`pointer-events-none absolute left-1/2 transition-all duration-700 ${
          phase === "enter" ? "bottom-[18%] scale-110" : "bottom-[28%] scale-90"
        } -translate-x-1/2`}
        aria-hidden
      >
        <div className="h-24 w-56 rounded-[40%] border-2 border-white/25 bg-white/5 shadow-[0_0_40px_rgba(255,200,120,0.15)] sm:h-28 sm:w-72" />
        <div className="mx-auto mt-[-0.35rem] h-2 w-40 rounded-full bg-white/20 sm:w-52" />
      </div>

      {presented?.portrait ? (
        <div
          className="relative z-10 mx-auto mt-10 flex flex-col items-center gap-2"
          data-testid="fight-intro-portrait"
          data-corner={presented.corner}
        >
          {presented.portrait}
        </div>
      ) : null}

      <div className="relative z-10 mt-auto flex flex-col gap-3 p-4 pb-6">
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">Narrador</p>
        <p className="font-display text-xl leading-snug sm:text-2xl" data-testid="fight-intro-line">
          {line}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setPhase("done");
            }}
            data-testid="fight-intro-skip"
          >
            Saltar
          </Button>
        </div>
      </div>
    </section>
  );
}
