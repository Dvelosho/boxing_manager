import type {
  GameEvent,
  GameEventCategory,
  GameEventHighlight,
} from "./types.js";

export type NarratorSummary = {
  tickStart: number;
  tickEnd: number;
  text: string;
  highlight: GameEventHighlight;
  category: GameEventCategory;
  /** True when this summary is a critical moment surfaced immediately. */
  immediate: boolean;
};

export type SummarizeWindowOptions = {
  /** Map fighter ids → display names for Spanish copy. */
  names?: Record<string, string>;
};

export type NarratorFeedOptions = SummarizeWindowOptions & {
  /** Aggregate combat events across this many ticks (default 10). */
  windowTicks?: number;
};

const ACTION_ES: Record<string, string> = {
  jab: "jab",
  directo: "directo",
  cross: "directo",
  gancho: "gancho",
  hook: "gancho",
  uppercut: "uppercut",
  body_shot: "golpe al cuerpo",
  jab_body: "jab al cuerpo",
  hook_body: "gancho al cuerpo",
  overhand: "overhand",
  long_guard_play: "juego de guardia larga",
  peek_pressure: "presión peek",
  clinch_work: "trabajo de clinch",
  check_hook: "check hook",
  liver_shot: "golpe al hígado",
  footwork_in: "juego de pies adentro",
  footwork_out: "juego de pies afuera",
  guardia: "guardia",
  juegoPies: "juego de pies",
  clinch: "clinch",
};

type PunchBucket = {
  landed: Record<string, number>;
  missed: Record<string, number>;
  blocked: number;
  counters: number;
  /** Combo names opened in this window, in order. */
  combos: string[];
  totalLanded: number;
  totalMissed: number;
};

function displayName(
  id: string | undefined,
  names?: Record<string, string>,
): string {
  if (!id) return "el boxeador";
  return names?.[id] ?? id;
}

function actionLabel(actionId: unknown): string {
  if (typeof actionId !== "string" || !actionId) return "golpe";
  return ACTION_ES[actionId] ?? actionId.replace(/_/g, " ");
}

function emptyBucket(): PunchBucket {
  return {
    landed: {},
    missed: {},
    blocked: 0,
    counters: 0,
    combos: [],
    totalLanded: 0,
    totalMissed: 0,
  };
}

function bump(map: Record<string, number>, key: string): void {
  map[key] = (map[key] ?? 0) + 1;
}

function countPhrase(n: number, singular: string, plural: string): string {
  if (n <= 0) return "";
  if (n === 1) return `un ${singular}`;
  if (n === 2) return `dos ${plural}`;
  if (n === 3) return `tres ${plural}`;
  return `${n} ${plural}`;
}

function joinSpanish(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0]!;
  if (parts.length === 2) return `${parts[0]} y ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`;
}

function landedPhrase(bucket: PunchBucket): string {
  const bits: string[] = [];
  for (const [action, n] of Object.entries(bucket.landed)) {
    const label = actionLabel(action);
    bits.push(countPhrase(n, label, `${label}s`).replace(/^un /, "un "));
  }
  // Fix pluralization for words that don't take simple -s well is fine for UI
  return joinSpanish(bits.filter(Boolean));
}

function missedPhrase(bucket: PunchBucket): string {
  const bits: string[] = [];
  for (const [action, n] of Object.entries(bucket.missed)) {
    const label = actionLabel(action);
    bits.push(countPhrase(n, label, `${label}s`));
  }
  return joinSpanish(bits.filter(Boolean));
}

function isCriticalMoment(event: GameEvent): boolean {
  if (event.type === "KNOCKDOWN" || event.type === "KO" || event.type === "TKO") {
    return true;
  }
  if (event.type === "getup") return true;
  if (event.category === "knockdown" || event.category === "getup") return true;
  if (
    event.highlight === "knockdown" ||
    event.highlight === "getup" ||
    event.highlight === "epic" ||
    event.highlight === "critical"
  ) {
    // Phase "critical" combat noise stays aggregated; only KD/getup/KO above
    // plus explicit knockdown/getup highlights.
    if (event.category === "combat" && event.type === "punch_landed") {
      return false;
    }
    if (event.category === "phase" || event.type === "phase_event") {
      return false;
    }
    if (event.type === "STAGGER" || event.type === "CUT") return true;
    if (event.type === "COUNTER_HIT") return false;
  }
  return false;
}

function replaceFighterIds(
  text: string,
  names?: Record<string, string>,
): string {
  if (!names) return text;
  let out = text;
  // Longer ids first so "fighter1" wins over "fighter"
  const ids = Object.keys(names).sort((a, b) => b.length - a.length);
  for (const id of ids) {
    const name = names[id]!;
    if (!id) continue;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${escaped}\\b`, "g"), name);
  }
  return out;
}

function criticalText(
  event: GameEvent,
  names?: Record<string, string>,
): string {
  const data = event.data ?? {};
  if (typeof data.message === "string" && data.message.trim()) {
    return replaceFighterIds(data.message, names);
  }
  const target = displayName(event.target, names);
  if (event.type === "KNOCKDOWN") {
    const attacker = displayName(
      typeof data.attackerId === "string" ? data.attackerId : undefined,
      names,
    );
    return `¡Knockdown! ${attacker} manda a ${target} a la lona.`;
  }
  if (event.type === "getup") {
    const gt = data.getupType;
    if (gt === "FAILED") {
      return `${target} no logra levantarse.`;
    }
    return `${target} se levanta y vuelve al combate.`;
  }
  if (event.type === "KO") {
    return `¡KO! ${target} no puede continuar.`;
  }
  if (event.type === "TKO") {
    return `¡TKO! El árbitro detiene el combate.`;
  }
  if (event.type === "CUT") {
    return `${target} sufre un corte.`;
  }
  if (event.type === "STAGGER") {
    return `${target} queda aturdido.`;
  }
  return typeof data.message === "string"
    ? data.message
    : `Momento decisivo para ${target}.`;
}

function narrativeFromBuckets(
  buckets: Map<string, PunchBucket>,
  names?: Record<string, string>,
): string | null {
  const entries = [...buckets.entries()].filter(
    ([, b]) =>
      b.totalLanded > 0 ||
      b.totalMissed > 0 ||
      b.blocked > 0 ||
      b.counters > 0 ||
      b.combos.length > 0,
  );
  if (entries.length === 0) return null;

  // Prefer the busiest attacker as subject
  entries.sort((a, b) => {
    const score = (x: PunchBucket) =>
      x.totalLanded * 3 +
      x.counters * 2 +
      x.combos.length * 2 +
      x.totalMissed +
      x.blocked;
    return score(b[1]) - score(a[1]);
  });

  const sentences: string[] = [];

  for (const [attackerId, bucket] of entries) {
    const attacker = displayName(attackerId, names);
    const parts: string[] = [];

    if (bucket.combos.length > 0) {
      parts.push(
        `lanza la combinación ${joinSpanish(bucket.combos.map((c) => `«${c}»`))}`,
      );
    }

    if (bucket.totalLanded > 0) {
      const landed = landedPhrase(bucket);
      if (landed) {
        parts.push(`conecta ${landed}`);
      } else {
        parts.push(
          `conecta ${countPhrase(bucket.totalLanded, "golpe", "golpes")}`,
        );
      }
    }

    if (bucket.counters > 0) {
      parts.push(
        bucket.counters === 1
          ? "enciende un contragolpe"
          : `enciende ${bucket.counters} contragolpes`,
      );
    }

    if (bucket.blocked > 0) {
      parts.push(
        bucket.blocked === 1
          ? "encuentra la guardia rival"
          : `choca ${bucket.blocked} veces contra la guardia`,
      );
    }

    if (bucket.totalMissed > 0) {
      const missed = missedPhrase(bucket);
      if (bucket.totalLanded > 0 || bucket.counters > 0) {
        parts.push(
          missed
            ? `pero falla ${missed}`
            : `pero falla ${countPhrase(bucket.totalMissed, "golpe", "golpes")}`,
        );
      } else {
        parts.push(
          missed
            ? `falla ${missed}`
            : `falla ${countPhrase(bucket.totalMissed, "golpe", "golpes")}`,
        );
      }
    }

    if (parts.length === 0) continue;

    // Soft connector between positive then "pero"
    let body = parts[0]!;
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i]!;
      if (p.startsWith("pero ")) {
        body += `, ${p}`;
      } else {
        body += ` y ${p}`;
      }
    }
    sentences.push(`${attacker} ${body}`);
  }

  if (sentences.length === 0) return null;
  if (sentences.length === 1) return `${sentences[0]}.`;
  return `${sentences[0]}; ${sentences[1]}.`;
}

/**
 * Build one ringside-narrator sentence for events in [tickStart, tickEnd].
 * Deterministic: no Math.random / Date.now — wording depends only on inputs.
 */
export function summarizeWindow(
  events: readonly GameEvent[],
  tickStart: number,
  tickEnd: number,
  opts: SummarizeWindowOptions = {},
): NarratorSummary | null {
  const window = events.filter(
    (e) => e.tick >= tickStart && e.tick <= tickEnd,
  );
  if (window.length === 0) return null;

  const critical = window.filter(isCriticalMoment);
  if (critical.length > 0) {
    // Prefer the last critical in the window (KO after failed getup, etc.)
    const event = critical[critical.length - 1]!;
    return {
      tickStart,
      tickEnd,
      text: criticalText(event, opts.names),
      highlight: event.highlight ?? "critical",
      category: event.category ?? "knockdown",
      immediate: true,
    };
  }

  const buckets = new Map<string, PunchBucket>();
  let highest: GameEventHighlight = "none";

  for (const event of window) {
    if (
      event.highlight === "major" ||
      event.highlight === "phase" ||
      event.highlight === "critical" ||
      event.highlight === "epic"
    ) {
      if (highest === "none" || event.highlight === "major") {
        highest = event.highlight === "phase" ? "phase" : event.highlight;
      }
    }

    const data = event.data ?? {};
    const attackerId =
      typeof data.attackerId === "string"
        ? data.attackerId
        : event.type === "punch_missed" ||
            event.type === "punch_landed" ||
            event.type === "punch_blocked" ||
            event.type === "COUNTER_HIT"
          ? String(data.attackerId ?? event.target)
          : null;

    if (!attackerId && event.type !== "punch_blocked") continue;

    const key =
      attackerId ??
      (typeof data.attackerId === "string" ? data.attackerId : event.target);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = emptyBucket();
      buckets.set(key, bucket);
    }

    const actionId =
      typeof data.actionId === "string"
        ? data.actionId
        : typeof data.punch === "string"
          ? data.punch
          : "golpe";

    if (event.type === "punch_landed") {
      bump(bucket.landed, actionId);
      bucket.totalLanded += 1;
    } else if (event.type === "punch_missed") {
      bump(bucket.missed, actionId);
      bucket.totalMissed += 1;
    } else if (event.type === "punch_blocked") {
      bucket.blocked += 1;
    } else if (event.type === "COUNTER_HIT") {
      bucket.counters += 1;
      bump(bucket.landed, actionId);
      bucket.totalLanded += 1;
    } else if (event.type === "combo") {
      bucket.combos.push(
        typeof data.name === "string" ? data.name : String(data.comboId ?? "combo"),
      );
    }
  }

  const text = narrativeFromBuckets(buckets, opts.names);
  if (!text) return null;

  return {
    tickStart,
    tickEnd,
    text,
    highlight: highest,
    category: "combat",
    immediate: false,
  };
}

/**
 * Walk an event log and emit narrator summaries:
 * - Critical moments (KD / getup / KO) surface immediately
 * - Other combat aggregates every `windowTicks` ticks
 *
 * Full deterministic EventLog remains available via the input array.
 */
export function buildNarratorFeed(
  events: readonly GameEvent[],
  opts: NarratorFeedOptions = {},
): NarratorSummary[] {
  const windowTicks = opts.windowTicks ?? 10;
  if (events.length === 0) return [];

  const feed: NarratorSummary[] = [];
  const maxTick = events.reduce((m, e) => Math.max(m, e.tick), 0);
  let cursor = events.reduce((m, e) => Math.min(m, e.tick), maxTick);

  // Emit criticals immediately in tick order, and flush combat windows.
  const combatBuffer: GameEvent[] = [];
  let windowStart = cursor;

  const flushCombat = (endTick: number) => {
    if (combatBuffer.length === 0) return;
    const summary = summarizeWindow(combatBuffer, windowStart, endTick, opts);
    combatBuffer.length = 0;
    if (summary) feed.push({ ...summary, immediate: false });
  };

  // Process in tick order
  const sorted = [...events].sort((a, b) => a.tick - b.tick || 0);
  for (const event of sorted) {
    if (isCriticalMoment(event)) {
      flushCombat(event.tick - 1);
      feed.push({
        tickStart: event.tick,
        tickEnd: event.tick,
        text: criticalText(event, opts.names),
        highlight: event.highlight ?? "critical",
        category: event.category ?? "knockdown",
        immediate: true,
      });
      windowStart = event.tick + 1;
      continue;
    }

    if (
      event.type === "punch_landed" ||
      event.type === "punch_missed" ||
      event.type === "punch_blocked" ||
      event.type === "COUNTER_HIT" ||
      event.type === "combo"
    ) {
      if (combatBuffer.length === 0) {
        windowStart = event.tick;
      }
      combatBuffer.push(event);
      if (event.tick - windowStart + 1 >= windowTicks) {
        flushCombat(event.tick);
        windowStart = event.tick + 1;
      }
    }
  }

  flushCombat(maxTick);
  return feed;
}
