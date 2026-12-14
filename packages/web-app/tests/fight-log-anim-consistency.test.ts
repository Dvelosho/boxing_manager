/**
 * Presentation must show the same punches the log narrates: family from
 * actionId, outcome anim from event type, no invented strikes on combo announce.
 * Engine results stay untouched (ENGINE_VERSION / seed fingerprints).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ENGINE_VERSION,
  simulateBout,
  type BoutFighter,
  type BoutInput,
} from "@boxing-manager/sim-core/bout";
import type { GameEvent, RoundPlan } from "@boxing-manager/sim-core/types";
import { punchLabel } from "../src/data/actionLabels";
import { MOVE_LABELS } from "../src/data/trainingLabels";
import { eventCues, punchAnim } from "../src/render/animations";
import { buildFightPlayback } from "../src/utils/fightPlayback";
import { fightWithSeed, findFight } from "./helpers/fights";

type ActionEntry = { id: string; type: string };
type ActionsFile = { actions: Record<string, ActionEntry> };

const actionsCatalog = JSON.parse(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      "../../sim-core/data/actions.json",
    ),
    "utf8",
  ),
) as ActionsFile;

const PUNCH_TYPES = new Set(["punch_landed", "punch_missed", "punch_blocked"]);

const FAMILY_BY_PREFIX: Array<{ test: (id: string) => boolean; family: string }> = [
  { test: (id) => id.startsWith("jab"), family: "jab" },
  {
    test: (id) =>
      id.startsWith("cross") ||
      id === "directo" ||
      id.startsWith("overhand") ||
      id.startsWith("long_guard"),
    family: "cross",
  },
  {
    test: (id) =>
      id.startsWith("hook") ||
      id.startsWith("gancho") ||
      id.includes("hook") ||
      id.startsWith("liver") ||
      id.startsWith("peek_"),
    family: "hook",
  },
  {
    test: (id) => id.startsWith("uppercut") || id.startsWith("clinch_"),
    family: "uppercut",
  },
];

function expectedFamily(actionId: string): string {
  for (const rule of FAMILY_BY_PREFIX) {
    if (rule.test(actionId)) return rule.family;
  }
  return "jab";
}

function plan(guardia = "alta", slots: Partial<RoundPlan> = {}): RoundPlan {
  return {
    postura: "orthodox",
    guardia,
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
    slot4: "uppercut",
    slot5: "esquiva",
    slot6: "guardia",
    slot7: null,
    combo: "jab_cross",
    tactica: "normal",
    ...slots,
  };
}

const fighter = (style: string, plans: RoundPlan[]): BoutFighter => ({
  primaries: { fuerza: 60, agilidad: 58, vitalidad: 58 },
  style,
  skills: {
    jab: 55,
    cross: 52,
    hook: 50,
    uppercut: 48,
    jab_fuerte: 40,
    hook_fuerte: 40,
    uppercut_fuerte: 40,
  },
  combosSkill: 40,
  learnedCombos: ["jab_cross", "jab_jab"],
  plans,
});

function boutInput(seed: number): BoutInput {
  return {
    rounds: 3,
    seed,
    fighter1: fighter("estilista", [plan("alta")]),
    fighter2: fighter("fajador", [plan("philly_shell")]),
  };
}

describe("catálogo ofensivo → familia de animación", () => {
  const offensiveIds = Object.values(actionsCatalog.actions)
    .filter((a) => a.type === "offensive")
    .map((a) => a.id);

  it("cubre los 36 golpes ofensivos del catálogo", () => {
    expect(offensiveIds.length).toBe(36);
    for (const id of offensiveIds) {
      expect(punchAnim(id)).toBe(expectedFamily(id));
    }
  });

  it("el narrador no deja el id crudo de un golpe del catálogo", () => {
    for (const id of offensiveIds) {
      const label = punchLabel(id);
      expect(label).not.toBe(id);
      expect(label.length).toBeGreaterThan(0);
      expect(MOVE_LABELS[id] ?? label).toBeTruthy();
    }
  });
});

describe("log ↔ animación (playback)", () => {
  it("cada punch_* del playback anima la familia del actionId y el resultado", () => {
    const { playback } = fightWithSeed(42);
    const punchEvents = playback.events.filter((e) => PUNCH_TYPES.has(e.type));
    expect(punchEvents.length).toBeGreaterThan(10);

    for (const event of punchEvents) {
      const actionId = String(event.data.actionId ?? "");
      expect(actionId.length).toBeGreaterThan(0);
      const cues = eventCues(event);
      const attackerSide =
        event.data.attackerId === "fighter1"
          ? "a"
          : event.data.attackerId === "fighter2"
            ? "b"
            : null;
      expect(attackerSide).not.toBeNull();
      expect(cues[attackerSide!].anim).toBe(punchAnim(actionId));

      const defenderSide = attackerSide === "a" ? "b" : "a";
      if (event.type === "punch_landed") {
        expect(["stagger", "hit_body", "wobble"]).toContain(cues[defenderSide].anim);
      } else if (event.type === "punch_blocked") {
        expect(cues[defenderSide].anim).toBe("block");
      } else if (event.data.evaded === true) {
        expect(["dodge", "dodge_pull", "dodge_slip_l", "dodge_slip_r"]).toContain(
          cues[defenderSide].anim,
        );
      }
    }
  });

  it("el anuncio de combo no anima golpes que aún no salieron en el log", () => {
    const { playback } = findFight(
      "combo-announce",
      3,
      ({ playback: p }) => p.events.some((e) => e.type === "combo"),
      5_000,
    );
    const combos = playback.events.filter((e) => e.type === "combo");
    expect(combos.length).toBeGreaterThan(0);
    for (const event of combos) {
      const cues = eventCues(event);
      const side =
        event.data.attackerId === "fighter1"
          ? "a"
          : event.data.attackerId === "fighter2"
            ? "b"
            : null;
      expect(side).not.toBeNull();
      expect(cues[side!].anim).toBe("idle");
      expect(cues[side!].queue).toBeUndefined();
      expect(cues[side!].flash).toBe(false);
    }
  });

  it("misma pelea: cada actionId del log tiene etiqueta y familia de canvas", () => {
    const { playback } = fightWithSeed(11);
    for (const event of playback.events) {
      if (!PUNCH_TYPES.has(event.type)) continue;
      const id = String(event.data.actionId);
      const label = punchLabel(id);
      expect(label.length).toBeGreaterThan(0);
      // No raw catalog id left as the only spoken text for variants.
      if (id.includes("_")) expect(label).not.toBe(id);
      expect(punchAnim(id)).toBe(expectedFamily(id));
    }
  });
});

describe("invariancia del motor (presentación no altera resultados)", () => {
  const SEEDS = [1, 7, 42, 99, 12345] as const;

  it("ENGINE_VERSION sigue en 5", () => {
    expect(ENGINE_VERSION).toBe(5);
  });

  it("mismas seeds → mismo ganador, método y daño total", () => {
    for (const seed of SEEDS) {
      const a = simulateBout(boutInput(seed));
      const b = simulateBout(boutInput(seed));
      expect(a.winner).toBe(b.winner);
      expect(a.method).toBe(b.method);
      expect(a.engineVersion).toBe(ENGINE_VERSION);
      expect(totalDamage(a.eventLog)).toBe(totalDamage(b.eventLog));
      expect(fingerprint(a.eventLog)).toBe(fingerprint(b.eventLog));
    }
  });

  it("buildFightPlayback no cambia el resultado ni el orden de golpes", () => {
    for (const seed of SEEDS) {
      const result = simulateBout(boutInput(seed));
      const playback = buildFightPlayback(result, { names: { a: "A", b: "B" } });
      const summaryWinner =
        result.winner === "fighter1" ? "a" : result.winner === "fighter2" ? "b" : "draw";
      expect(playback.summary.winner).toBe(summaryWinner);
      expect(playback.summary.method).toBe(result.method);
      expect(playback.engineVersion).toBe(ENGINE_VERSION);

      const rawPunches = result.eventLog
        .filter((e) => PUNCH_TYPES.has(e.type))
        .map((e) => `${e.type}:${e.data.attackerId}:${e.data.actionId}:${e.data.evaded === true}`);
      const playPunches = playback.events
        .filter((e) => PUNCH_TYPES.has(e.type))
        .map((e) => `${e.type}:${e.data.attackerId}:${e.data.actionId}:${e.data.evaded === true}`);
      expect(playPunches).toEqual(rawPunches);
    }
  });
});

function totalDamage(log: GameEvent[]): number {
  let sum = 0;
  for (const e of log) {
    if (e.type !== "punch_landed" && e.type !== "punch_blocked") continue;
    const d = e.data.damage;
    if (typeof d === "number") sum += d;
  }
  return Math.round(sum * 1000) / 1000;
}

function fingerprint(log: GameEvent[]): string {
  return log
    .filter((e) => PUNCH_TYPES.has(e.type) || e.type === "match_end" || e.type === "KNOCKDOWN")
    .map(
      (e) =>
        `${e.type}|${e.target}|${String(e.data.actionId ?? "")}|${String(e.data.attackerId ?? "")}|${String(e.data.damage ?? "")}|${String(e.data.winner ?? "")}`,
    )
    .join(";");
}
