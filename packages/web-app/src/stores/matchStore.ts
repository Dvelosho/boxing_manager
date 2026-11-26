import { create } from "zustand";
import type { GameEvent } from "@boxing-manager/sim-core/types";

export type PlaybackSpeed = 1 | 2 | 4;

export type MatchHudSnapshot = {
  round: number;
  ticksRemaining: number;
  tickDurationMs: number;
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
  hud: MatchHudSnapshot | null;
  setEventLog: (events: GameEvent[]) => void;
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  setSeekIndex: (index: number) => void;
  setHud: (hud: MatchHudSnapshot | null) => void;
  reset: () => void;
};

const initial = {
  eventLog: [] as GameEvent[],
  playing: false,
  speed: 1 as PlaybackSpeed,
  seekIndex: 0,
  hud: null as MatchHudSnapshot | null,
};

export const useMatchStore = create<MatchStore>((set) => ({
  ...initial,
  setEventLog: (eventLog) => set({ eventLog, seekIndex: 0 }),
  setPlaying: (playing) => set({ playing }),
  togglePlaying: () => set((s) => ({ playing: !s.playing })),
  setSpeed: (speed) => set({ speed }),
  setSeekIndex: (seekIndex) => set({ seekIndex }),
  setHud: (hud) => set({ hud }),
  reset: () => set({ ...initial }),
}));
