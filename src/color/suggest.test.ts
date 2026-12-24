import { expect, test } from 'vitest';
import { cmykToRgb, hexToRgb, rgbToCmyk } from '.';
import { rgbToOklch, suggest } from './suggest';

// Worked examples from https://www.w3.org/TR/css-color-4/, rounded as published there.
test.each([
  ['blue', '#0000ff', { l: 0.452, c: 0.313, h: 264.1 }],
  ['yellow', '#ffff00', { l: 0.968, c: 0.211, h: 109.8 }],
])('rgbToOklch matches the published value for %s', (_name, hex, published) => {
  const { l, c, h } = rgbToOklch(hexToRgb(hex)!);
  expect(Math.abs(l - published.l)).toBeLessThan(0.001);
  expect(Math.abs(c - published.c)).toBeLessThan(0.001);
  expect(Math.abs(h - published.h)).toBeLessThan(0.1);
});

const LIGHTNESS = ['Lighter', 'Darker'];
const ALL = [...LIGHTNESS, 'Opposite', 'Neighbour −30°', 'Neighbour +30°', 'Third −120°', 'Third +120°'];

test.each([
  ['mid blue', rgbToCmyk({ r: 40, g: 80, b: 160 }), ALL],
  ['saturated red', { c: 0, m: 1, y: 1, k: 0 }, ALL],
  ['black', { c: 0, m: 0, y: 0, k: 1 }, ['Lighter']],
  ['black without black ink', { c: 1, m: 1, y: 1, k: 0 }, ['Lighter']],
  ['white', { c: 0, m: 0, y: 0, k: 0 }, ['Darker']],
  ['grey', { c: 0, m: 0, y: 0, k: 0.5 }, LIGHTNESS],
])('suggestions for %s are the expected ones and in range', (_name, cmyk, names) => {
  const suggestions = suggest(cmyk);
  expect(suggestions.map((s) => s.name)).toEqual(names);
  for (const value of suggestions.flatMap((s) => Object.values(s.cmyk))) {
    // Also fails for NaN.
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(1);
  }
});

test('bringing colours back into range does not shift lightness or hue', () => {
  const red = { c: 0, m: 1, y: 1, k: 0 };
  const { l, h } = rgbToOklch(cmykToRgb(red));
  const expected = [[l + (1 - l) / 4, 0], [l * 0.75, 0], [l, 180], [l, -30], [l, 30], [l, -120], [l, 120]];
  suggest(red).forEach(({ name, cmyk }, i) => {
    const actual = rgbToOklch(cmykToRgb(cmyk));
    const [lightness, turn] = expected[i];
    expect(actual.l, name).toBeCloseTo(lightness, 3);
    expect(actual.h, name).toBeCloseTo((h + turn + 360) % 360, 1);
  });
});
