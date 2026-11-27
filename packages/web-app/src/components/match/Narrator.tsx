import { useEffect, useMemo, useRef, useState } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";

import { NARRATOR_FADE_MS, NARRATOR_MAX_QUEUE } from "../../config/fightTiming";
import type { CornerOrNeutral } from "../../config/corners";
import {
  DEFAULT_FIGHTER_IDS,
  eventCorner,
  eventSide,
  paletteFor,
  type FighterIds,
  type Side,
} from "../../utils/corners";

const TEMPLATES: Record<string, (e: GameEvent) => string> = {
  punch_landed: (e) =>
    `¡${String(e.data.action ?? "Golpe")} conecta${e.highlight === "critical" ? " limpio" : ""}!`,
  punch_missed: () => "Falla el intento…",
  punch_blocked: () => "Bloqueado con la guardia.",
  KNOCKDOWN: () => "¡¡CAÍDA!! El árbitro empieza la cuenta.",
  getup: (e) =>
    e.data.success === false
      ? "No se levanta a tiempo…"
      : "¡Se levanta! Sigue en pelea.",
  KO: () => "¡KNOCKOUT! Fin del combate.",
  TKO: () => "El árbitro detiene el combate. ¡TKO!",
  CUT: () => "Se abre un corte.",
  STAGGER: () => "Tambalea tras el impacto.",
  COUNTER_HIT: () => "¡Contragolpe demoledor!",
  combo: (e) =>
    `¡Combinación${e.data.exclusive === true ? " de estilo" : ""}! ${String(e.data.name ?? e.data.comboId ?? "")}`.trim(),
  round_start: (e) => `Comienza el asalto ${String(e.data.round ?? "")}.`,
  round_end: () => "Fin del asalto.",
  match_end: () => "Suena la campana final.",
  phase_event: (e) => String(e.data.message ?? "El ritmo cambia."),
  info: (e) => String(e.data.message ?? ""),
};

function lineFor(event: GameEvent): string {
  const fn = TEMPLATES[event.type];
  if (fn) return fn(event);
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
    const text = lineFor(event);
    if (!text) return;
    const id = ++seqRef.current;
    const side = eventSide(event, ids);
    const name = side === "a" ? fighterAName : side === "b" ? fighterBName : null;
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
