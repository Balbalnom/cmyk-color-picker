import { describe, expect, test } from 'vitest';
import { cmykToRgb, rgbToHex } from '../color';
import { PAINT_SETS, paintPalette } from '.';

describe.each(PAINT_SETS)('$name', (set) => {
  const hexes = set.paints.map(({ cmyk }) => rgbToHex(cmykToRgb(cmyk)));

  test('has 1 to 64 paints', () => {
    expect(set.paints.length).toBeGreaterThan(0);
    expect(set.paints.length).toBeLessThanOrEqual(64);
  });

  test('has no color twice', () => {
    expect(new Set(hexes).size).toBe(hexes.length);
  });

  test('has only known finishes', () => {
    for (const { code, finish } of set.paints) expect(['gloss', 'matt', 'metallic'], code).toContain(finish);
  });

  test('has no white placeholders', () => {
    const white = set.paints.filter((_, i) => hexes[i] === '#ffffff');
    expect(white.filter(({ name }) => !/white/i.test(name))).toEqual([]);
  });
});

test('ids are unique in all sets', () => {
  const ids = PAINT_SETS.flatMap((set) => paintPalette(set).swatches.map(({ id }) => id));
  expect(new Set(ids).size).toBe(ids.length);
});

test('a palette swatch carries the code, name and finish', () => {
  const { name, swatches } = paintPalette(PAINT_SETS.find((set) => set.name === 'Tamiya X')!);
  expect(name).toBe('Tamiya X');
  expect(swatches.find(({ id }) => id === 'paint-X-11')).toMatchObject({ name: 'X-11 Chrome silver', finish: 'metallic' });
});
