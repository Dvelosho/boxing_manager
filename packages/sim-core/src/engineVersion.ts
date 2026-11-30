/**
 * Version of the fight engine. Same seed + same inputs only reproduce the same
 * fight under the same version, so anything that stores a seed to replay a
 * fight later must store the version it was played with.
 *
 * Bump it whenever a change alters the outcome of existing seeds, and add a
 * line here:
 *  - 1: original engine. A downed boxer could still be hit while the count ran.
 *  - 2: a downed boxer cannot be hit; the standing boxer waits until the
 *       get-up sequence ends (stands, KO or end of round).
 *
 * Adding purely descriptive events (no RNG draw, no state change, such as
 * COUNTER_HIT and STAGGER) keeps outcomes and does not need a bump.
 *
 * Fights saved before this field existed carry no version and count as 1.
 */
export const ENGINE_VERSION = 2;

/** Version assumed for fights saved without an `engineVersion`. */
export const LEGACY_ENGINE_VERSION = 1;

/** Version of a saved fight; missing or invalid values mean the legacy engine. */
export function engineVersionOf(saved: number | null | undefined): number {
  return typeof saved === "number" && Number.isInteger(saved) && saved >= 1
    ? saved
    : LEGACY_ENGINE_VERSION;
}

/** True when a saved fight was played with the engine running now. */
export function isCurrentEngine(saved: number | null | undefined): boolean {
  return engineVersionOf(saved) === ENGINE_VERSION;
}
