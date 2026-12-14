/**
 * Single weight class for boxers the player can create or find (scout / gym
 * search / create form) until more classes open. Keep in sync with the
 * tutorial starter so the early game stays in one division.
 *
 * To unlock more classes later: replace this constant with a list or feature
 * flag and restore the category pickers that currently hard-wire it.
 */

import { tutorialConfig } from "./tutorial.js";

/** Weight class id used for creation and scouting finds. */
export const PLAYABLE_WEIGHT_CLASS: string = tutorialConfig.firstBoxer.weightClass;
