import { expect, test } from 'vitest';
import { cmykToRgb, hexToRgb, rgbToCmyk, rgbToHex } from '../color';
import type { Swatch } from '../types';
import { formatPalette, parsePalette } from './index';

function parsed(text: string, fileName?: string) {
  const result = parsePalette(text, fileName);
  if ('error' in result) throw new Error(result.error);
  return result;
}

const summary = (swatches: Swatch[]) => swatches.map(({ name, cmyk }) => [name, rgbToHex(cmykToRgb(cmyk))]);
const named = (...names: string[]): Swatch[] =>
  names.map((name, i) => ({ id: `swatch-${i}`, name, cmyk: rgbToCmyk(hexToRgb('#1a1c2c')!) }));
const distinctHexes = (count: number) => Array.from({ length: count }, (_, i) => rgbToHex({ r: i, g: 0, b: 0 }));

test('reads a hex list with Windows line endings, comments, blank lines and repeats', () => {
  const { name, swatches } = parsed('\uFEFF# Night colors\r\n1a1c2c\r\n\r\n  #5D275D \r\n#fff\r\n1A1C2C\r\n', 'my.night.hex');
  expect(name).toBe('my.night');
  expect(summary(swatches)).toEqual([['#1a1c2c', '#1a1c2c'], ['#5d275d', '#5d275d'], ['#ffffff', '#ffffff']]);
});

test('reads a .gpl file laid out as GIMP writes it', () => {
  const { name, swatches } = parsed('GIMP Palette\nName: Dusk\nColumns: 4\n# a comment\n\n 26  28  44\tNight sky\n255 205 117\n', 'x.gpl');
  expect(name).toBe('Dusk');
  expect(summary(swatches)).toEqual([['Night sky', '#1a1c2c'], ['#ffcd75', '#ffcd75']]);
});

test('reads a .gpl file laid out as Lospec writes it', () => {
  const { name, swatches } = parsed(
    'GIMP Palette\r\n#Palette Name: Sweetie 16\r\n#Description: By <a href="x">GrafxKid</a>.\r\n#Colors: 2\r\n26\t28\t44\t1a1c2c\r\n93\t39\t93\t5d275d\r\n',
  );
  expect(name).toBe('Sweetie 16');
  expect(summary(swatches)).toEqual([['1a1c2c', '#1a1c2c'], ['5d275d', '#5d275d']]);
});

test('JSON keeps names and exact CMYK, even for mixes that share a hex', () => {
  const swatches: Swatch[] = [
    { id: 'swatch-1', name: '<b>空</b> "sky"', cmyk: { c: 1 / 3, m: 0.1, y: 0, k: 0.07 } },
    { id: 'db16-0', name: '', cmyk: { c: 1 / 3 + 1e-9, m: 0.1, y: 0, k: 0.07 } },
  ];
  const text = formatPalette('My palette', swatches, 'json');
  const back = parsed('\uFEFF' + text, 'other.json');
  expect(back.name).toBe('My palette');
  expect(back.swatches.map(({ name, cmyk }) => ({ name, cmyk }))).toEqual(swatches.map(({ name, cmyk }) => ({ name, cmyk })));
});

test('ids are unique across imports and ignore ids in the file', () => {
  const text = JSON.stringify({ name: 'A', swatches: named('Sky') });
  const ids = [text, text, 'fff\n000'].flatMap((file) => parsed(file).swatches.map(({ id }) => id));
  expect(new Set(ids).size).toBe(4);
  for (const id of ids) expect(id).toMatch(/^import-/);
});

test('JSON keeps finishes, and the same color in two finishes stays two colors', () => {
  const [color] = named('Red');
  const swatches: Swatch[] = [{ ...color, finish: 'gloss' }, { ...color, finish: 'metallic' }, color, { ...color, finish: 'matt' }];
  const finishes = parsed(formatPalette('A', swatches, 'json')).swatches.map(({ finish }) => finish);
  // No finish means matt, so the last one is a repeat.
  expect(finishes).toEqual(['gloss', 'metallic', undefined]);
});

test('an unknown finish in JSON is read as matt', () => {
  const [{ finish }] = parsed(jsonWith({ ...named('Red')[0], finish: 'satin' })).swatches;
  expect(finish).toBeUndefined();
});

const jsonWith = (swatch: unknown) => JSON.stringify({ name: 'A', swatches: [swatch] });

test.each([
  ['an empty file', ' \r\n', /empty/],
  ['only comments', '# nothing here\n', /No colors/],
  ['a mistyped hex color', 'ffffff\n\n#12345\n', /Line 3 /],
  ['HTML', '<script>alert(1)</script>', /Line 1 /],
  ['a .gpl channel over 255', 'GIMP Palette\n256 0 0\n', /Line 2 /],
  ['a .gpl line with two numbers', 'GIMP Palette\n1 2 Night\n', /Line 2 /],
  ['broken JSON', '{"name": "A", "swatches": [', /damaged/],
  ['JSON of another shape', '["#ffffff"]', /not a palette/],
  ['a null swatch', jsonWith(null), /not a palette/],
  ['a channel that is text', jsonWith({ name: 'A', cmyk: { c: '0', m: 0, y: 0, k: 0 } }), /not a palette/],
  ['a channel over 1', jsonWith({ name: 'A', cmyk: { c: 50, m: 0, y: 0, k: 0 } }), /not a palette/],
  ['65 colors', distinctHexes(65).join('\n'), /65 colors/],
])('refuses %s', (_name, text, message) => {
  expect(parsePalette(text)).toEqual({ error: expect.stringMatching(message) });
});

test('repeats do not count towards the limit of 64', () => {
  const hexes = distinctHexes(64);
  expect(parsed([...hexes, hexes[0]].join('\n')).swatches).toHaveLength(64);
});

test('writes a hex list the way Lospec does', () => {
  expect(formatPalette('A', named('Sky', 'Sea'), 'hex')).toBe('1a1c2c\n1a1c2c\n');
});

test('CSS names are safe and unique', () => {
  const css = formatPalette('A', named('Sky', 'sky!', 'Sky 2', '空 色', 'x: red; } </style>', '***', '', '#1a1c2c', 'ª'), 'css');
  const variables = ['sky', 'sky-2', 'sky-2-2', '空-色', 'x-red-style', 'color', 'color-2', '1a1c2c', 'a'];
  expect(css).toBe(`:root {\n${variables.map((variable) => `  --${variable}: #1a1c2c;\n`).join('')}}\n`);
});
