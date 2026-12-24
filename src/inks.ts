import type { InkSet, PrintSettings } from './types';

export const INKS: InkSet = {
  c: { r: 0x28, g: 0xc8, b: 0xe4 },
  m: { r: 0xe4, g: 0x28, b: 0xb0 },
  y: { r: 0xf2, g: 0xe2, b: 0x1c },
  k: { r: 0x15, g: 0x13, b: 0x1a },
  paper: { r: 0xd9, g: 0xd9, b: 0xd7 },
};

export const DEFAULT_SETTINGS: PrintSettings = {
  dotPitch: 5,
  grain: 0.35,
  misregister: 0.3,
  spin: true,
  layers: { c: true, m: true, y: true, k: true },
  preset: 'standard',
};
