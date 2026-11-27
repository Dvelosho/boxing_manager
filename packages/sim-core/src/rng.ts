/**
 * Deterministic PRNG — mulberry32.
 * Never uses Math.random() or Date.now().
 */

export interface RNG {
  /** Original / current seed (unsigned 32-bit). */
  readonly seed: number;
  /** Next float in [0, 1). */
  next(): number;
  /** Independent RNG; seed derived deterministically from current state. */
  fork(): RNG;
}

/** Force into unsigned 32-bit. */
function u32(n: number): number {
  return n >>> 0;
}

/**
 * Create a mulberry32 generator from a numeric seed.
 * Passing the same seed always yields the same sequence.
 */
export function createRng(seed: number): RNG {
  let state = u32(seed);

  const rng: RNG = {
    get seed() {
      return state;
    },
    next() {
      state = u32(state + 0x6d2b79f5);
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    fork() {
      // Advance parent once so fork() itself is a state transition,
      // then mix into an independent seed that does not share `state`.
      const mix = rng.next();
      const childSeed = u32(Math.imul(u32(mix * 0x100000000), 0x9e3779b9) ^ state);
      return createRng(childSeed === 0 ? 1 : childSeed);
    },
  };

  return rng;
}

/**
 * 32-bit FNV-1a seed from stable text parts (ids, dates). Same parts → same
 * seed on every device and reload; never use time or Math.random here.
 */
export function fightSeed(...parts: readonly string[]): number {
  const text = parts.join("|");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
