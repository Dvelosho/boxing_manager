import { create } from "zustand";
import type { GameEvent } from "@boxing-manager/sim-core/types";

/** Speeds exposed in the fight UI (matches PLAYBACK_SPEEDS). */
export type PlaybackSpeed = 1 | 2;

export type MatchHudSnapshot = {
  round: number;
  ticksRemaining: number;
  tickDurationMs: number;
  /** Shared ring distance after the current event. Older logs omit it. */
  distance?: "close" | "mid" | "long";
  fighterA: {
    id: string;
    name: string;
    hp: number;
    hpMax: number;
    energy: number;
    energyMax: number;
    equilibrium: number;
    equilibriumMax: number;
    punchesLanded: number;
    /** Combo ritmo (resets each round); hidden when absent. */
    ritmo?: number;
    ritmoMax?: number;
  };
  fighterB: {
    id: string;
    name: string;
    hp: number;
    hpMax: number;
    energy: number;
    energyMax: number;
    equilibrium: number;
    equilibriumMax: number;
    punchesLanded: number;
    /** Combo ritmo (resets each round); hidden when absent. */
    ritmo?: number;
    ritmoMax?: number;
  };
};

type MatchStore = {
  eventLog: GameEvent[];
  playing: boolean;
  speed: PlaybackSpeed;
  seekIndex: number;
  setEventLog: (events: GameEvent[]) => void;
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  setSeekIndex: (index: number) => void;
  reset: () => void;
};

const initial = {
  eventLog: [] as GameEvent[],
  playing: false,
  speed: 1 as PlaybackSpeed,
  seekIndex: 0,
};

export const useMatchStore = create<MatchStore>((set) => ({
  ...initial,
  setEventLog: (eventLog) => set({ eventLog, seekIndex: 0 }),
  setPlaying: (playing) => set({ playing }),
  togglePlaying: () => set((s) => ({ playing: !s.playing })),
  setSpeed: (speed) => set({ speed }),
  setSeekIndex: (seekIndex) => set({ seekIndex }),
  reset: () => set({ ...initial }),
}));
