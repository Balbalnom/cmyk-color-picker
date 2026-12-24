import './finish.css';
import { hexToRgb, rgbToHex } from '../color';
import type { Finish } from '../types';

/** The finish in words. The look alone is not accessible, so show or announce this wherever a chip is used. */
export const FINISH_LABELS: Record<Finish, string> = { gloss: 'Gloss', matt: 'Matt', metallic: 'Metallic' };

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);

/** The light and dark a chip is drawn with, next to its own color. Set by eye, not measured. */
export function finishColors(color: string, finish: Finish): { highlight: string; shade: string } {
  const rgb = hexToRgb(color)!;
  /** The color times `gain`, then `white` (0–1) of the way to white. Neither step changes the hue. */
  const lit = (gain: number, white: number) => {
    const channel = (v: number) => v * gain * (1 - white) + 255 * white;
    return rgbToHex({ r: channel(rgb.r), g: channel(rgb.g), b: channel(rgb.b) });
  };
  if (finish === 'matt') return { highlight: color, shade: color };
  if (finish === 'gloss') return { highlight: lit(1, 0.92), shade: lit(0.6, 0) };
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const chroma = max - Math.min(rgb.r, rgb.g, rgb.b);
  // White in the light turns a strong color pastel, but greys, gold and copper need it to look like metal.
  // So it fades out as the color gets stronger, and later for hues within 24 degrees of gold and copper.
  const fromGold = rgb.r === max ? Math.abs((60 * (rgb.g - rgb.b)) / (chroma || 1) - 36) : 24;
  const warm = clamp((24 - fromGold) / 12);
  const strong = clamp((chroma - 12 - 110 * warm) / 25);
  // Brightened only until the strongest channel is full, because clipping would shift the hue.
  const gain = Math.min(1.6 + 0.5 * strong, 255 / max);
  return { highlight: lit(gain, 0.35 - 0.27 * strong), shade: lit(0.3, 0) };
}

/** Draws a chip of any size. Safe to call on every refresh. `color` is the hex color as printed. */
export function paintChip(chip: HTMLElement, color: string, finish: Finish = 'matt') {
  const { highlight, shade } = finishColors(color, finish);
  chip.dataset.finish = finish;
  chip.style.backgroundColor = color;
  chip.style.setProperty('--highlight', highlight);
  chip.style.setProperty('--shade', shade);
}

// One light for every metallic chip: 0 with the cursor at the top left of the window, 1 at the bottom right.
// The tests run without a window.
globalThis.addEventListener?.('pointermove', ({ clientX, clientY }) => {
  const light = (clientX / innerWidth + clientY / innerHeight) / 2;
  document.documentElement.style.setProperty('--light', light.toFixed(3));
});
