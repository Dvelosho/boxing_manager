import { useEffect, useMemo, useRef, useState } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";

import { NARRATOR_FADE_MS, NARRATOR_MAX_QUEUE } from "../../config/fightTiming";
import type { CornerOrNeutral } from "../../config/corners";
import {
  DEFAULT_FIGHTER_IDS,
  eventCorner,
  eventSide,
  paletteFor,
  sideOfFighter,
  type FighterIds,
  type Side,
} from "../../utils/corners";
import { punchLabel } from "../../data/actionLabels";
import {
  fallLines,
  lineSeed,
  outLine,
  standLines,
  staysLines,
  type Line,
  type LineKind,
} from "../../data/refereeLines";

type Names = { a: string; b: string };

/** Crowd lines sit apart from the corners' blue and red. */
const CROWD_COLOR = "#fbbf24";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function winnerName(e: GameEvent, names: Names, ids: FighterIds): string | null {
  const side = sideOfFighter(e.data.winner, ids);
  return side ? names[side] : null;
}

function matchEndLine(e: GameEvent, names: Names, ids: FighterIds): string {
  const winner = winnerName(e, names, ids);
  const score = `${String(e.data.score1 ?? 0)}-${String(e.data.score2 ?? 0)}`;
  if (e.data.method === "ko" || e.data.method === "tko") {
    const how = e.data.method === "ko" ? "KO" : "KO técnico";
    return winner
      ? `¡${winner} gana por ${how} en el asalto ${String(e.data.round ?? "")}!`
      : `Fin del combate por ${how}.`;
  }
  if (e.data.method === "decision") {
    return winner
      ? `Las tarjetas dicen ${score}: ¡${winner} gana por decisión!`
      : `Las tarjetas dicen ${score}: empate.`;
  }
  return "Suena la campana final.";
}

const TEMPLATES: Record<
  string,
  (e: GameEvent, names: Names, ids: FighterIds) => string
> = {
  punch_landed: (e) => {
    const punch = punchLabel(e.data.actionId);
    const bodySuffix =
      e.data.punchTarget === "body" && !/cuerpo|hígado|higado/i.test(punch)
        ? " al cuerpo"
        : "";
    return `¡${capitalize(punch)} conecta${bodySuffix}!`;
  },
  punch_missed: (e) =>
    e.data.evaded === true
      ? `Lanza el ${punchLabel(e.data.actionId)}… ¡y se lo esquivan!`
      : `Falla el ${punchLabel(e.data.actionId)}.`,
  punch_blocked: (e) => `${capitalize(punchLabel(e.data.actionId))} contra la guardia.`,
  KO: (e) =>
    typeof e.data.count === "number"
      ? outLine(lineSeed(e.tick, e.target)).text
      : "¡KNOCKOUT! Fin del combate.",
  TKO: () => "El árbitro detiene el combate. ¡TKO!",
  CUT: () => "Se abre un corte.",
  STAGGER: () => "Tambalea tras el impacto.",
  COUNTER_HIT: () => "¡Contragolpe demoledor!",
  combo: (e) =>
    `¡Combinación${e.data.exclusive === true ? " de estilo" : ""}! ${String(e.data.name ?? e.data.comboId ?? "")}`.trim(),
  round_start: (e) => `Comienza el asalto ${String(e.data.round ?? "")}.`,
  round_end: (e) =>
    typeof e.data.round === "number" ? `Fin del asalto ${e.data.round}.` : "Fin del asalto.",
  match_end: matchEndLine,
  phase_event: (e) => String(e.data.message ?? "El ritmo cambia."),
  info: (e) => String(e.data.message ?? ""),
};

/** Lines that already name the boxers (no name prefix needed). */
const SELF_NAMED = new Set(["phase_event"]);

/** Knockdown and get-up events speak with the narrator and the crowd. */
function refereeLines(event: GameEvent): Line[] | null {
  const seed = lineSeed(event.tick, event.target);
  if (event.type === "KNOCKDOWN") return fallLines(seed);
  if (event.type === "getup") {
    const count = event.data.count ?? 8;
    return event.data.success === false
      ? staysLines(seed, String(count))
      : standLines(seed, Number(count));
  }
  return null;
}

function linesFor(event: GameEvent, names: Names, ids: FighterIds): Line[] {
  const referee = refereeLines(event);
  if (referee) return referee;
  const fn = TEMPLATES[event.type];
  const text = fn
    ? fn(event, names, ids)
    : event.highlight === "epic"
      ? "¡Momento épico en el ring!"
      : "";
  return text ? [{ kind: "narrator", text }] : [];
}

type QueueItem = {
  id: number;
  text: string;
  epic: boolean;
  corner: CornerOrNeutral;
  side: Side | null;
  name: string | null;
  kind: LineKind;
};

type PushBase = {
  side: Side | null;
  corner: CornerOrNeutral;
  /** Prefix the line with the boxer's name. */
  named: boolean;
  epic: boolean;
};

/** A line spoken at a moment of the count (not tied to a log event). */
export type NarratorCue = {
  /** Changes for every new line, so each one is shown once. */
  key: string;
  line: Line;
  /** Boxer on the canvas, for the colour of the line. */
  side: Side | null;
};

type Props = {
  event: GameEvent | null;
  cue?: NarratorCue | null;
  fighterAName?: string;
  fighterBName?: string;
  ids?: FighterIds;
};

/**
 * Spanish fight narrator (ÉPICA 8 B.7). Lives in a panel under the ring.
 * Each line takes the colour of the corner of the boxer it is about
 * (blue = A, red = B); round and result lines stay neutral.
 */
export function Narrator({
  event,
  cue = null,
  fighterAName = "Tú",
  fighterBName = "Rival",
  ids = DEFAULT_FIGHTER_IDS,
}: Props) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const seqRef = useRef(0);
  const lastKey = useRef<string | null>(null);

  const timers = useRef<Set<number>>(new Set());
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  const push = (lines: Line[], base: PushBase) => {
    const items: QueueItem[] = lines.map((line) => {
      const crowd = line.kind === "crowd";
      const side = crowd ? null : base.side;
      return {
        id: ++seqRef.current,
        text: line.text,
        kind: line.kind,
        epic: base.epic && !crowd,
        corner: crowd ? "neutral" : base.corner,
        side,
        name: crowd ? "Público" : base.named ? (side === "a" ? fighterAName : side === "b" ? fighterBName : null) : null,
      };
    });
    setQueue((q) => [...q, ...items].slice(-NARRATOR_MAX_QUEUE));
    for (const item of items) {
      const t = window.setTimeout(() => {
        timers.current.delete(t);
        setQueue((q) => q.filter((x) => x.id !== item.id));
      }, NARRATOR_FADE_MS);
      timers.current.add(t);
    }
  };

  useEffect(() => {
    if (!event) return;
    const key = `${event.tick}:${event.type}:${event.target}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    const lines = linesFor(event, { a: fighterAName, b: fighterBName }, ids);
    if (lines.length === 0) return;
    push(lines, {
      side: eventSide(event, ids),
      corner: eventCorner(event, ids),
      named: !SELF_NAMED.has(event.type),
      epic: event.highlight === "epic" || event.type === "KO",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);

  const lastCue = useRef<string | null>(null);
  useEffect(() => {
    if (!cue || lastCue.current === cue.key) return;
    lastCue.current = cue.key;
    push([cue.line], { side: cue.side, corner: "neutral", named: false, epic: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue]);

  const items = useMemo(() => queue, [queue]);

  return (
    <div
      className="flex h-24 w-full shrink-0 flex-col items-stretch gap-1 overflow-x-hidden overflow-y-auto rounded-sm border border-white/10 bg-black/35 px-2 py-2"
      data-testid="narrator"
      aria-live="polite"
      aria-label="Narrador"
    >
      {items.map((item) => {
        const palette = paletteFor(item.corner);
        const edge =
          item.side === "b"
            ? { borderRight: `4px solid ${palette.solid}` }
            : { borderLeft: `4px solid ${palette.solid}` };
        return (
          <div
            key={item.id}
            data-testid="narrator-line"
            data-corner={item.corner}
            data-kind={item.kind}
            className={`narrator-line max-w-full rounded px-3 py-1.5 text-sm text-[#f5f5f7] shadow ${
              item.side === "b" ? "self-end text-right" : item.side === "a" ? "self-start" : "text-center"
            } ${item.epic ? "narrator-epic" : ""} ${item.kind === "crowd" ? "text-xs italic" : ""}`}
            style={{
              backgroundColor: item.corner === "neutral" ? palette.tint : "rgba(8, 8, 12, 0.82)",
              backgroundImage: `linear-gradient(${palette.tint}, ${palette.tint})`,
              ...(item.corner === "neutral" ? {} : edge),
            }}
          >
            {item.name ? (
              <>
                <span
                  className="font-display font-semibold tracking-wide"
                  style={{ color: item.kind === "crowd" ? CROWD_COLOR : palette.text }}
                  data-testid="narrator-name"
                >
                  {item.name}
                </span>{" "}
              </>
            ) : null}
            {item.text}
          </div>
        );
      })}
    </div>
  );
}
