import {
  defaultSocialEventsPath,
  socialEventsPath,
  type RosterWeightBoxer,
} from "@boxing-manager/sim-core/social";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";

/** Eventos viven dentro de Social → categoría de peso. */
export function eventsPathForRoster(
  roster: readonly RosterWeightBoxer[],
): string {
  return defaultSocialEventsPath(roster);
}

/** Fallback estático (tests / redirects sin roster a mano). */
export const EVENTS_PATH = socialEventsPath(PLAYABLE_WEIGHT_CLASS);

/** Legacy Boxeadores → Eventos tab. */
export const LEGACY_EVENTS_TAB_PATH = "/boxeadores?tab=eventos";
