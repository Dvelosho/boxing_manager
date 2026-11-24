import type { Phase } from "./phase.js";
import type { GameEvent, GameEventCategory, GameEventHighlight } from "./types.js";

/**
 * Append-only combat event log with highlight / category / phase filters.
 */
export class EventLog {
  private readonly events: GameEvent[] = [];

  push(event: GameEvent): void {
    this.events.push(event);
  }

  pushMany(events: readonly GameEvent[]): void {
    for (const e of events) this.push(e);
  }

  getAll(): readonly GameEvent[] {
    return this.events;
  }

  getByHighlight(highlight: GameEventHighlight): GameEvent[] {
    return this.events.filter((e) => e.highlight === highlight);
  }

  getByCategory(category: GameEventCategory): GameEvent[] {
    return this.events.filter((e) => e.category === category);
  }

  getByPhase(phase: Phase | string): GameEvent[] {
    return this.events.filter((e) => e.phase === phase);
  }

  /** Knockdowns, getups, KO/TKO and other critical moments. */
  getCriticalMoments(): GameEvent[] {
    return this.events.filter((e) => {
      if (e.highlight === "knockdown" || e.highlight === "getup") return true;
      if (e.category === "knockdown" || e.category === "getup") return true;
      return e.type === "KNOCKDOWN" || e.type === "KO" || e.type === "TKO";
    });
  }

  toJSON(): GameEvent[] {
    return [...this.events];
  }

  get length(): number {
    return this.events.length;
  }
}
