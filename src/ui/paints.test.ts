import { expect, test } from 'vitest';
import { PAINT_SETS, paintPalette } from '../paints';
import { formatPalette, type Palette, parsePalette } from '../palette';
import { findChosen, findSet, nextChip } from './paints';
import { DEFAULT_STATE } from './state';

test.each(PAINT_SETS.map((set, i) => [set.name, i]))('%s is found, and its export keeps every finish', (name, i) => {
  const palette = paintPalette(PAINT_SETS[i]);
  expect(findSet(palette)).toBe(i);

  const imported = parsePalette(formatPalette(name, palette.swatches, 'json')) as Palette;
  const plain = ({ swatches }: Palette) => swatches.map(({ name, cmyk, finish }) => ({ name, cmyk, finish }));
  expect(plain(imported)).toEqual(plain(palette));
  expect(findSet(imported)).toBe(-1);
});

test('a palette that is not a set, or is empty, is not found', () => {
  expect(findSet(DEFAULT_STATE.palette)).toBe(-1);
  expect(findSet({ name: 'Empty', swatches: [] })).toBe(-1);
});

test('the chosen chip has the current color and finish, and a missing finish is matt', () => {
  const cmyk = { c: 0.1, m: 0.2, y: 0.3, k: 0.4 };
  const swatches = [
    { id: 'a', name: 'Gold', cmyk, finish: 'metallic' as const },
    { id: 'b', name: 'Tan', cmyk },
  ];
  const state = { ...DEFAULT_STATE, palette: { name: 'Mine', swatches }, current: { ...cmyk } };
  expect(findChosen({ ...state, finish: 'metallic' })).toBe(0);
  expect(findChosen({ ...state, finish: 'matt' })).toBe(1);
  expect(findChosen({ ...state, finish: 'gloss' })).toBe(-1);
  expect(findChosen({ ...state, finish: 'matt', current: { ...cmyk, k: 0.5 } })).toBe(-1);
});

test('keys move through the chart and stop at its edges', () => {
  // 10 chips in rows of 4.
  const from = (index: number, key: string) => nextChip(key, index, 10, 4);
  expect(from(3, 'ArrowRight')).toBe(4);
  expect(from(4, 'ArrowLeft')).toBe(3);
  expect(from(1, 'ArrowDown')).toBe(5);
  expect(from(5, 'ArrowUp')).toBe(1);
  expect(from(5, 'Home')).toBe(0);
  expect(from(5, 'End')).toBe(9);
  expect(from(0, 'ArrowLeft')).toBe(0);
  expect(from(9, 'ArrowRight')).toBe(9);
  expect(from(7, 'ArrowDown')).toBe(7);
  expect(from(5, 'Tab')).toBeUndefined();
});
