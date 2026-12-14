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
 *  - 3: per-round tactics RPS (ofensiva/normal/defensiva) alter damage,
 *       accuracy, mitigation and AI scoring; DecisionEngine uses the fighter's
 *       move skills instead of a flat 50 for punches.
 *  - 4: per-round offensive/defensive slot percentages weight action selection
 *       (replacing fixed slot1>slot2 priority); energy fallback to cheaper moves;
 *       rival AI assigns percents with tactics. Legacy plans without pct fields
 *       parse as equal share among filled slots.
 *  - 5: catalog guard id matters — style↔guard RPS (damage taken / accuracy),
 *       moderate passive mitigation from guards.json, and covers[] can partially
 *       intercept without the active guardia action. Active guardBonus retuned
 *       so DR does not stack past the old feel.
 *
 * Adding purely descriptive events (no RNG draw, no state change, such as
 * COUNTER_HIT and STAGGER) keeps outcomes and does not need a bump.
 *
 * Fights saved before this field existed carry no version and count as 1.
 */
export const ENGINE_VERSION = 5;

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
