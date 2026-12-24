import { INKS } from './inks';
import type { InkSet } from './types';

export const PRESETS: { id: string; name: string; inks: InkSet }[] = [
  { id: 'standard', name: 'Standard', inks: INKS },
  {
    // Matched by eye: dull inks on thin grey-yellow paper.
    id: 'newsprint',
    name: 'Newsprint',
    inks: {
      c: { r: 0x3a, g: 0x9f, b: 0xb8 },
      m: { r: 0xc4, g: 0x4a, b: 0x86 },
      y: { r: 0xe6, g: 0xcf, b: 0x3c },
      k: { r: 0x2e, g: 0x2b, b: 0x2a },
      paper: { r: 0xdc, g: 0xd5, b: 0xc3 },
    },
  },
  {
    // Riso Blue, Fluorescent Pink, Yellow and Black, with values from
    // https://github.com/mattdesl/riso-colors, which takes them from stencil.wiki/colors.
    // Using Blue in place of cyan is our choice. The paper is matched by eye.
    id: 'riso',
    name: 'Riso',
    inks: {
      c: { r: 0x00, g: 0x78, b: 0xbf },
      m: { r: 0xff, g: 0x48, b: 0xb0 },
      y: { r: 0xff, g: 0xe8, b: 0x00 },
      k: { r: 0x00, g: 0x00, b: 0x00 },
      paper: { r: 0xf4, g: 0xf0, b: 0xe6 },
    },
  },
  {
    // Matched by eye: the standard inks, slightly dulled, on brown wrapping paper.
    id: 'kraft',
    name: 'Kraft',
    inks: {
      c: { r: 0x30, g: 0xb0, b: 0xc8 },
      m: { r: 0xd0, g: 0x38, b: 0x98 },
      y: { r: 0xf0, g: 0xd8, b: 0x30 },
      k: { r: 0x1c, g: 0x18, b: 0x16 },
      paper: { r: 0xc4, g: 0x9a, b: 0x6c },
    },
  },
];

export function presetInks(id: string): InkSet {
  return PRESETS.find((preset) => preset.id === id)?.inks ?? INKS;
}
