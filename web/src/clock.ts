// How the village clock follows real time from one frame to the next. No imports: tests load it under plain node.

/** Most real time (seconds) one frame may move the village clock: down to 2 frames a second the clock keeps real time (it once stopped at 0.1 s,
 *  so below 10 frames a second the village, and a PvP battle both sides play, ran slower than real time). A longer gap (a stall, a tab coming
 *  back) counts as this much, so there is no catch-up burst. */
export const CLOCK_MAX_GAP = 0.5;
/** Most ticks one frame may run: a frame never carries a burst of battle ticks. */
export const CLOCK_MAX_TICKS = 2;
/** Most ticks the clock may be behind real time: a machine too slow even for that lets the village slow down instead of piling up work. */
export const CLOCK_MAX_DEBT = 2;

/** The real time between two frames that the clock counts, in seconds. */
export const clockGap = (ms: number): number => Math.max(0, Math.min(CLOCK_MAX_GAP, ms / 1000));
/** Ticks owed after a frame's gap at `rate` ticks a second. */
export const owe = (acc: number, gap: number, rate: number): number => Math.min(CLOCK_MAX_DEBT, acc + gap * rate);
/** How many of the ticks owed this frame runs. */
export const ticksThisFrame = (acc: number): number => Math.min(CLOCK_MAX_TICKS, Math.floor(acc));
