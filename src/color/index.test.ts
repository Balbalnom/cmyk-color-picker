import { expect, test } from 'vitest';
import { INKS } from '../inks';
import { cmykToRgb, cmykToScreenRgb, DB16, hexToRgb, rgbToCmyk, rgbToHex } from '.';

test('rgbToCmyk converts a mixed colour', () => {
  const { c, m, y, k } = rgbToCmyk({ r: 40, g: 80, b: 160 });
  expect(c).toBeCloseTo(0.75);
  expect(m).toBeCloseTo(0.5);
  expect(y).toBe(0);
  expect(k).toBeCloseTo(0.37);
});

test.each([
  ['black', { r: 0, g: 0, b: 0 }, { c: 0, m: 0, y: 0, k: 1 }],
  ['white', { r: 255, g: 255, b: 255 }, { c: 0, m: 0, y: 0, k: 0 }],
  ['red', { r: 255, g: 0, b: 0 }, { c: 0, m: 1, y: 1, k: 0 }],
  ['green', { r: 0, g: 255, b: 0 }, { c: 1, m: 0, y: 1, k: 0 }],
  ['blue', { r: 0, g: 0, b: 255 }, { c: 1, m: 1, y: 0, k: 0 }],
])('rgbToCmyk converts %s', (_name, rgb, cmyk) => {
  expect(rgbToCmyk(rgb)).toEqual(cmyk);
});

test('RGB survives a round trip through CMYK', () => {
  const levels = [0, 1, 50, 127, 200, 255];
  for (const r of levels) {
    for (const g of levels) {
      for (const b of levels) {
        const back = cmykToRgb(rgbToCmyk({ r, g, b }));
        const error = Math.max(Math.abs(back.r - r), Math.abs(back.g - g), Math.abs(back.b - b));
        expect(error, `rgb(${r}, ${g}, ${b})`).toBeLessThanOrEqual(1);
      }
    }
  }
});

test('zero ink on screen is the paper colour', () => {
  expect(cmykToScreenRgb({ c: 0, m: 0, y: 0, k: 0 })).toEqual(INKS.paper);
});

test('inks multiply on screen in proportion to their amount', () => {
  const white = { r: 255, g: 255, b: 255 };
  const inks = { c: { r: 0, g: 255, b: 255 }, m: { r: 255, g: 51, b: 255 }, y: white, k: white, paper: { r: 200, g: 200, b: 200 } };
  const screen = cmykToScreenRgb({ c: 0.5, m: 1, y: 0, k: 0 }, inks);
  expect(screen.r).toBeCloseTo(100);
  expect(screen.g).toBeCloseTo(40);
  expect(screen.b).toBeCloseTo(200);
});

test.each(['#1af', '1AF', '#11aaff', '11AAFF'])('hexToRgb accepts %s', (hex) => {
  expect(hexToRgb(hex)).toEqual({ r: 0x11, g: 0xaa, b: 0xff });
});

test.each(['', '#', '#12', '#1234', '#12345', '#1234567', '#12345678', '#ggg', '##fff', ' #fff', '#fff\n'])(
  'hexToRgb rejects %j',
  (hex) => {
    expect(hexToRgb(hex)).toBeNull();
  },
);

test('rgbToHex pads, rounds and clamps', () => {
  expect(rgbToHex({ r: 9.6, g: -5, b: 300 })).toBe('#0a00ff');
});

test('DB16 has 16 swatches with ids db16-0 to db16-15', () => {
  expect(DB16.map((swatch) => swatch.id)).toEqual(Array.from({ length: 16 }, (_, i) => `db16-${i}`));
});
