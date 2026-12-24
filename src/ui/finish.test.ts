import { expect, test } from 'vitest';
import { hexToRgb } from '../color';
import { finishColors } from './finish';

const COLORS = ['#d7263d', '#1f4fa3', '#c9a227', '#2f7d3b', '#4a1030'];

function measure(hex: string) {
  const { r, g, b } = hexToRgb(hex)!;
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  const sector = max === r ? (g - b) / chroma : max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
  return { hue: (sector * 60 + 360) % 360, chroma, min: max - chroma, light: r + g + b };
}

test('matt has no light or dark of its own', () => {
  expect(finishColors('#d7263d', 'matt')).toEqual({ highlight: '#d7263d', shade: '#d7263d' });
});

test('the gloss highlight is near white for any color', () => {
  for (const color of [...COLORS, '#000000', '#ffffff']) {
    expect(measure(finishColors(color, 'gloss').highlight).min).toBeGreaterThan(230);
  }
});

test.each(COLORS)('metallic %s keeps its hue and goes from brighter to darker than the color', (color) => {
  const { highlight, shade } = finishColors(color, 'metallic');
  const plain = measure(color);
  const bright = measure(highlight);
  expect(Math.abs(bright.hue - plain.hue)).toBeLessThan(2);
  expect(bright.chroma).toBeGreaterThan(plain.chroma);
  expect(bright.light).toBeGreaterThan(plain.light * 1.2);
  expect(measure(shade).light).toBeLessThan(plain.light * 0.5);
});

test('the metallic highlight of a strong color is not pastel, and gold and copper keep their pale shine', () => {
  const saturation = (color: string) => {
    const { chroma, min } = measure(finishColors(color, 'metallic').highlight);
    return chroma / (chroma + min);
  };
  // Red, blue and orange, then gold and copper, as printed with the standard inks.
  for (const color of ['#a33432', '#2c4370', '#b96c25']) expect(saturation(color)).toBeGreaterThan(0.53);
  expect(finishColors('#a4852e', 'metallic').highlight).toBe('#ffe088');
  expect(finishColors('#875332', 'metallic').highlight).toBe('#e6b08d');
});

test('metallic greys stay grey; black still gets a highlight and white a shade', () => {
  for (const grey of ['#000000', '#c0c0c0', '#ffffff']) {
    expect(measure(finishColors(grey, 'metallic').highlight).chroma).toBe(0);
  }
  expect(measure(finishColors('#000000', 'metallic').highlight).min).toBeGreaterThan(80);
  expect(measure(finishColors('#ffffff', 'metallic').shade).min).toBeLessThan(100);
});
