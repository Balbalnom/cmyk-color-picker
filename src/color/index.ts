import { INKS } from '../inks';
import type { CMYK, InkSet, RGB, Swatch } from '../types';

export function rgbToCmyk({ r, g, b }: RGB): CMYK {
  const max = Math.max(r, g, b);
  if (max === 0) return { c: 0, m: 0, y: 0, k: 1 };
  // (1 − R/255 − K) / (1 − K) with K = 1 − max/255 reduces to (max − R) / max.
  return { c: (max - r) / max, m: (max - g) / max, y: (max - b) / max, k: 1 - max / 255 };
}

/** Ideal inks. Channels are not rounded. */
export function cmykToRgb({ c, m, y, k }: CMYK): RGB {
  return { r: 255 * (1 - c) * (1 - k), g: 255 * (1 - m) * (1 - k), b: 255 * (1 - y) * (1 - k) };
}

/** The mix as printed: each ink multiplies the paper colour. Channels are not rounded. */
export function cmykToScreenRgb(cmyk: CMYK, inks: InkSet = INKS): RGB {
  const screen = { ...inks.paper };
  for (const ink of ['c', 'm', 'y', 'k'] as const) {
    for (const channel of ['r', 'g', 'b'] as const) {
      screen[channel] *= 1 - cmyk[ink] * (1 - inks[ink][channel] / 255);
    }
  }
  return screen;
}

export function hexToRgb(hex: string): RGB | null {
  let digits = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex)?.[1];
  if (!digits) return null;
  if (digits.length === 3) digits = digits.replace(/./g, '$&$&');
  const value = parseInt(digits, 16);
  return { r: value >> 16, g: (value >> 8) & 255, b: value & 255 };
}

export function rgbToHex({ r, g, b }: RGB): string {
  // Uint8ClampedArray rounds and clamps to 0–255.
  return '#' + [...new Uint8ClampedArray([r, g, b])].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// Hex values and order from https://lospec.com/palette-list/dawnbringer-16, which gives no colour names.
export const DB16: Swatch[] = [
  '#140c1c', '#442434', '#30346d', '#4e4a4e', '#854c30', '#346524', '#d04648', '#757161',
  '#597dce', '#d27d2c', '#8595a1', '#6daa2c', '#d2aa99', '#6dc2ca', '#dad45e', '#deeed6',
].map((hex, i) => ({ id: `db16-${i}`, name: `DB16 ${hex}`, cmyk: rgbToCmyk(hexToRgb(hex)!) }));
