/**
 * Colour helpers for glows and gradients. Plain functions, so they run in
 * render without allocating anything a style sheet would cache.
 */

/** "#RRGGBB" or "#RGB" → "rgba(r, g, b, alpha)". Anything else is returned unchanged. */
export function withAlpha(hex: string, alpha: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
}

function parseHex(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const digits = match[1].length === 3 ? [...match[1]].map((d) => d + d).join('') : match[1];
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)) as [number, number, number];
}

/**
 * A soft circular glow: solid at the centre, gone well before the edge, so a
 * glow view never shows a hard rim however it is scaled.
 */
export function glow(hex: string, alpha: number): string {
  return `radial-gradient(circle at center, ${withAlpha(hex, alpha)} 0%, ${withAlpha(hex, alpha * 0.45)} 32%, ${withAlpha(hex, 0)} 68%)`;
}

export type DayLight = 'dawn' | 'day' | 'dusk' | 'night';

/** The light outside, roughly — the glows follow it so the app feels in step with the day. */
export function dayLightAt(date: Date = new Date()): DayLight {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'dawn';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'dusk';
  return 'night';
}

/** Two glow colours per time of day. Warm in the morning, deep and quiet at night. */
export const DAYLIGHT_GLOWS: Record<DayLight, readonly [string, string]> = {
  dawn: ['#F4B183', '#F7D58A'],
  day: ['#9FB4FF', '#F2C48D'],
  dusk: ['#F09A7A', '#B49CF0'],
  night: ['#6F7BD9', '#9C8AE0'],
};

/** Warm, hopeful colours used after a heavy entry instead of mirroring the low mood back. */
export const LIFT_GLOW = '#F5C36B';
