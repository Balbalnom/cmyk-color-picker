// Stub: fixed return values until the colour module is built.
import { INKS } from '../inks';
import type { CMYK, InkSet, RGB, Swatch } from '../types';

export function rgbToCmyk(rgb: RGB): CMYK {
  return { c: 0, m: 0, y: 0, k: 0 };
}

export function cmykToRgb(cmyk: CMYK): RGB {
  return { r: 255, g: 255, b: 255 };
}

export function cmykToScreenRgb(cmyk: CMYK, inks: InkSet = INKS): RGB {
  return inks.paper;
}

export function hexToRgb(hex: string): RGB | null {
  return null;
}

export function rgbToHex(rgb: RGB): string {
  return '#ffffff';
}

export const DB16: Swatch[] = [];
