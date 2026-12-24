import { expect, test } from 'vitest';
import { type Palette, parsePalette } from '../palette';
import { exportNote, isBuiltIn, paletteToExport } from './palette';
import { DEFAULT_STATE } from './state';

const greys = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `grey-${i}`, name: 'Grey', cmyk: { c: 0, m: 0, y: 0, k: i / 255 } }));

test('DB16 is recognised after a reload, and an import named DB16 is not taken for it', () => {
  expect(isBuiltIn(JSON.parse(JSON.stringify(DEFAULT_STATE.palette)))).toBe(true);
  expect(isBuiltIn(parsePalette('#140c1c', 'DB16.hex') as Palette)).toBe(false);
});

test('an export holds the palette, the saved swatches or both', () => {
  const palette = { name: 'Mine', swatches: greys(2) };
  const saved = [{ ...greys(1)[0], id: 'swatch-1' }];
  const ids = (scope: 'palette' | 'saved' | 'both') =>
    paletteToExport({ ...DEFAULT_STATE, palette, saved }, scope).swatches.map(({ id }) => id);
  expect(ids('palette')).toEqual(['grey-0', 'grey-1']);
  expect(ids('saved')).toEqual(['swatch-1']);
  expect(ids('both')).toEqual(['grey-0', 'grey-1', 'swatch-1']);
});

test('says when an export is too big to import again, not counting repeats', () => {
  const note = (count: number, format: 'json' | 'hex') =>
    exportNote({ name: 'Greys', swatches: [...greys(count), ...greys(1)] }, format);
  expect(note(64, 'json')).toBe('');
  expect(note(65, 'json')).toContain('more than 64');
  expect(note(65, 'hex')).toContain('more than 64');
});
