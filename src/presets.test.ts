import { expect, test } from 'vitest';
import { INKS } from './inks';
import { presetInks, PRESETS } from './presets';

test('preset ids are unique', () => {
  expect(new Set(PRESETS.map((preset) => preset.id)).size).toBe(PRESETS.length);
});

test('presetInks finds a preset and falls back to standard', () => {
  expect(presetInks('riso').m).toEqual({ r: 0xff, g: 0x48, b: 0xb0 });
  expect(presetInks('standard')).toBe(INKS);
  expect(presetInks('no-such-preset')).toBe(INKS);
});
