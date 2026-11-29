/**
 * The breathing reset: in for 4 seconds, out for 6, six times — one minute.
 *
 * A longer out-breath than in-breath is the simplest pattern that reliably
 * slows people down, and it needs no holding, which some people find
 * uncomfortable. Six breaths a minute is the pace most guided exercises use.
 * Not a medical claim: the app only ever calls it "a minute to slow down".
 */

export const INHALE_MS = 4_000;
export const EXHALE_MS = 6_000;
export const BREATHS = 6;
export const CYCLE_MS = INHALE_MS + EXHALE_MS;
export const TOTAL_MS = CYCLE_MS * BREATHS;

export type BreathPhase = 'in' | 'out' | 'done';

export interface BreathMoment {
  phase: BreathPhase;
  /** 1-based breath number, for "3 of 6". */
  breath: number;
  /** Milliseconds left in the current phase — when the next cue is due. */
  remainingMs: number;
}

/** Where the exercise is after `elapsedMs`. */
export function breathAt(elapsedMs: number): BreathMoment {
  if (elapsedMs >= TOTAL_MS) return { phase: 'done', breath: BREATHS, remainingMs: 0 };
  const t = Math.max(0, elapsedMs);
  const breath = Math.floor(t / CYCLE_MS) + 1;
  const inCycle = t % CYCLE_MS;
  return inCycle < INHALE_MS
    ? { phase: 'in', breath, remainingMs: INHALE_MS - inCycle }
    : { phase: 'out', breath, remainingMs: CYCLE_MS - inCycle };
}

export const PHASE_WORDS: Record<BreathPhase, string> = {
  in: 'Breathe in',
  out: 'And slowly out',
  done: 'That was a minute just for you.',
};
