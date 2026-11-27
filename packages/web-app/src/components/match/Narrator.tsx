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

type Names = { a: string; b: string };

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
  punch_landed: (e) =>
    `¡${capitalize(punchLabel(e.data.actionId))} conecta${e.data.punchTarget === "body" ? " al cuerpo" : ""}!`,
  punch_missed: (e) =>
    e.data.evaded === true
      ? `Lanza el ${punchLabel(e.data.actionId)}… ¡y se lo esquivan!`
      : `Falla el ${punchLabel(e.data.actionId)}.`,
  punch_blocked: (e) => `${capitalize(punchLabel(e.data.actionId))} contra la guardia.`,
  KNOCKDOWN: () => "¡¡CAÍDA!! El árbitro empieza la cuenta.",
  getup: (e) =>
    e.data.success === false
      ? `Sigue en la lona… ¡${String(e.data.count ?? "")}!`
      : `¡Se levanta a la cuenta de ${String(e.data.count ?? 8)}! Sigue en pelea.`,
  KO: (e) =>
    typeof e.data.count === "number"
      ? `…¡9 y ${e.data.count}! No se levanta. ¡KNOCKOUT!`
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

function lineFor(event: GameEvent, names: Names, ids: FighterIds): string {
  const fn = TEMPLATES[event.type];
  if (fn) return fn(event, names, ids);
  if (event.highlight === "epic") return "¡Momento épico en el ring!";
  return "";
}

type QueueItem = {
  id: number;
  text: string;
  epic: boolean;
  corner: CornerOrNeutral;
  side: Side | null;
  name: string | null;
};

type Props = {
  event: GameEvent | null;
  fighterAName?: string;
  fighterBName?: string;
  ids?: FighterIds;
};

/**
 * Floating Spanish narrator (ÉPICA 8 B.7). Each line takes the colour of the
 * corner of the boxer it is about (blue = A, red = B); round and result lines
 * stay neutral.
 */
export function Narrator({
  event,
  fighterAName = "Tú",
  fighterBName = "Rival",
  ids = DEFAULT_FIGHTER_IDS,
}: Props) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const seqRef = useRef(0);
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    if (!event) return;
    const key = `${event.tick}:${event.type}:${event.target}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    const text = lineFor(event, { a: fighterAName, b: fighterBName }, ids);
    if (!text) return;
    const id = ++seqRef.current;
    const side = eventSide(event, ids);
    const name = SELF_NAMED.has(event.type)
      ? null
      : side === "a"
        ? fighterAName
        : side === "b"
          ? fighterBName
          : null;
    const corner = eventCorner(event, ids);
    setQueue((q) => {
      const next = [
        ...q,
        {
          id,
          text,
          corner,
          side,
          name,
          epic: event.highlight === "epic" || event.type === "KO",
        },
      ];
      return next.slice(-NARRATOR_MAX_QUEUE);
    });
    const t = window.setTimeout(() => {
      setQueue((q) => q.filter((item) => item.id !== id));
    }, NARRATOR_FADE_MS);
    return () => window.clearTimeout(t);
  }, [event]);

  const items = useMemo(() => queue, [queue]);

  return (
    <div
      className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex w-[92%] -translate-x-1/2 flex-col items-stretch gap-1"
      data-testid="narrator"
      aria-live="polite"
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
            className={`narrator-line max-w-full rounded px-3 py-1.5 text-sm text-[#f5f5f7] shadow ${
              item.side === "b" ? "self-end text-right" : item.side === "a" ? "self-start" : "text-center"
            } ${item.epic ? "narrator-epic" : ""}`}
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
                  style={{ color: palette.text }}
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
