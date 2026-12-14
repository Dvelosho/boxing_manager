/**
 * Fight playback pacing (UI only — never touches sim-core results).
 * All durations are real milliseconds at playback speed ×1; faster speeds
 * (×2) divide them proportionally.
 */

/** Time each event stays on screen before the next one (was 100 ms). */
export const EVENT_INTERVAL_MS = 1350;

/** Extra hold multiplier for dramatic events so they can be read. */
export const EVENT_HOLD_MULTIPLIER = {
  default: 1,
  major: 1.4,
  critical: 1.6,
  epic: 1.8,
  knockdown: 2,
  phase: 1.2,
} as const;

/** Pause between rounds: end banner, rest and countdown to the next bell. */
export const ROUND_BREAK_MS = 4000;

/** How long a narrator line stays visible. */
export const NARRATOR_FADE_MS = 4000;

/** Max narrator lines stacked on screen. */
export const NARRATOR_MAX_QUEUE = 3;

/** React state refresh rate for playback / countdown (Hz). */
export const PLAYBACK_STATE_HZ = 10;

/** Speeds exposed in the fight UI (×4 removed — use Adelantar round/pelea). */
export const PLAYBACK_SPEEDS = [1, 2] as const;

/** Hits in a row (rival never connects in between) that trigger the push-in. */
export const STREAK_ZOOM_MIN_HITS = 2;

/** Camera push-in scale reached at the peak of the zoom. */
export const STREAK_ZOOM_SCALE = 1.14;

/**
 * Push-in + return duration in ms at speed ×1 (divided by the playback speed).
 * Kept below EVENT_INTERVAL_MS so the camera is back to normal before the next
 * event: the zoom never lengthens the fight.
 */
export const STREAK_ZOOM_MS = 700;

/**
 * Referee count (presentation only: the sim already decided whether the boxer
 * gets up). While a boxer is down the fight waits on the knockdown and the
 * count runs 1..COUNT_MAX; every real ms below is at speed ×1.
 */
export const COUNT_MAX = 10;

/** Beat on the knockdown itself before the referee says "1". */
export const COUNT_LEAD_MS = 900;

/** Time between two numbers of the count. */
export const COUNT_STEP_MS = 1000;

/** Count reached when the bell saves a boxer who was still down. */
export const COUNT_BELL = 5;

/** Extra camera push-in per second counted, towards the boxer on the canvas. */
export const COUNT_ZOOM_STEP = 0.012;

/** Duration of one push-in step at speed ×1 (divided by the playback speed). */
export const COUNT_ZOOM_MS = 450;

/** Playback runs at this share of its speed right after a boxer stands. */
export const GETUP_SLOWMO_FACTOR = 0.5;

/** Events played in slow motion after the get-up (the get-up itself included). */
export const GETUP_SLOWMO_EVENTS = 2;

/** White-amber flash when a boxer stands, at speed ×1. */
export const GETUP_FLASH_MS = 650;

/**
 * Hard camera cut hold (close-up) at ×1 for comic beats (counter / KD / KO).
 * Kept well under EVENT_INTERVAL_MS so the cut never lengthens the fight.
 */
export const COMIC_CUT_HOLD_MS = 480;

/** Scale of a hard cut: counter / strong hit. */
export const COMIC_CUT_SCALE_COUNTER = 1.22;

/** Scale of a hard cut on knockdown. */
export const COMIC_CUT_SCALE_KD = 1.3;

/** Scale of a hard cut on KO / TKO. */
export const COMIC_CUT_SCALE_KO = 1.38;
