import { cmykToRgb, hexToRgb, rgbToCmyk, rgbToHex } from '../color';
import type { Swatch } from '../types';

// Formats, checked against:
// - GIMP .gpl: https://developer.gimp.org/core/standards/gpl/
// - Lospec hex export: https://lospec.com/palette-list/sweetie-16.hex (bare RRGGBB lines, CRLF)
// - Lospec .gpl export: https://lospec.com/palette-list/sweetie-16.gpl, which departs from
//   the GIMP page: CRLF, tabs, and the name in a "#Palette Name:" comment.

const MAX_COLOURS = 64;

export type Palette = { name: string; swatches: Swatch[] };

type Failure = { error: string };
type Colour = Omit<Swatch, 'id'>;
type Contents = { name?: string; colours: Colour[] };

/** Swatch names come from the file as they are: show them as text, never as HTML. */
export function parsePalette(text: string, fileName = ''): Palette | Failure {
  const start = text.trimStart();
  if (!start) return { error: 'This file is empty. Choose a file with at least one colour.' };

  const lines = text.split(/\r\n|\r|\n/).map((line) => line.trim());
  const contents = /^[{[]/.test(start)
    ? parseJson(start)
    : /^GIMP Palette\s/.test(start + '\n')
      ? parseGpl(lines)
      : parseHexList(lines);
  if ('error' in contents) return contents;

  const byCmyk = new Map<string, Colour>();
  for (const colour of contents.colours) {
    const { c, m, y, k } = colour.cmyk;
    const key = [c, m, y, k].join();
    if (!byCmyk.has(key)) byCmyk.set(key, colour);
  }
  if (byCmyk.size === 0) return { error: 'No colours were found in this file. Choose a file with at least one colour.' };
  if (byCmyk.size > MAX_COLOURS) {
    return { error: `This palette has ${byCmyk.size} colours. The most you can import is ${MAX_COLOURS}, so remove some and try again.` };
  }

  // Random per import, so importing twice, or after a reload, never repeats an id.
  const batch = crypto.getRandomValues(new Uint32Array(2)).join('-');
  return {
    name: contents.name || fileName.replace(/\.[^.]*$/, '') || 'Imported palette',
    swatches: [...byCmyk.values()].map((colour, i) => ({ id: `import-${batch}-${i}`, ...colour })),
  };
}

export function formatPalette(name: string, swatches: Swatch[], format: 'css' | 'json' | 'hex'): string {
  if (format === 'json') {
    // Ids are left out: they only mean something inside the app that made them.
    return JSON.stringify({ name, swatches: swatches.map(({ name, cmyk }) => ({ name, cmyk })) }, null, 2) + '\n';
  }
  const hexes = swatches.map(({ cmyk }) => rgbToHex(cmykToRgb(cmyk)));
  if (format === 'hex') return hexes.map((hex) => `${hex.slice(1)}\n`).join('');

  const used = new Set<string>();
  const variables = swatches.map((swatch, i) => {
    // NFKC turns the few letters CSS does not allow in a name, such as ª, into ones it does.
    const base = swatch.name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'color';
    let variable = base;
    for (let n = 2; used.has(variable); n++) variable = `${base}-${n}`;
    used.add(variable);
    return `  --${variable}: ${hexes[i]};\n`;
  });
  return `:root {\n${variables.join('')}}\n`;
}

function parseHexList(lines: string[]): Contents | Failure {
  const colours: Colour[] = [];
  for (const [i, line] of lines.entries()) {
    // "# " starts a comment. "#" straight before a character is a colour, so a mistyped one is reported.
    if (!line || /^#(\s|$)/.test(line)) continue;
    const rgb = hexToRgb(line);
    if (!rgb) {
      return { error: `Line ${i + 1} is not a hex colour like #1a2b3c. Fix it, or choose a hex list, a GIMP .gpl file or a JSON palette saved from this app.` };
    }
    colours.push({ name: rgbToHex(rgb), cmyk: rgbToCmyk(rgb) });
  }
  return { colours };
}

function parseGpl(lines: string[]): Contents | Failure {
  let name: string | undefined;
  const colours: Colour[] = [];
  for (const [i, line] of lines.entries()) {
    name ??= /^(?:#Palette )?Name:(.*)/.exec(line)?.[1].trim();
    if (!line || /^(#|GIMP Palette$|Name:|Columns:)/.test(line)) continue;
    const match = /^(\d+)\s+(\d+)\s+(\d+)(?:\s+(.*))?$/.exec(line);
    const [r, g, b] = match ? match.slice(1, 4).map(Number) : [];
    if (!match || Math.max(r, g, b) > 255) {
      return { error: `Line ${i + 1} is not a GIMP palette colour. It needs three numbers from 0 to 255, like "26 28 44 Night".` };
    }
    const rgb = { r, g, b };
    colours.push({ name: match[4] ?? rgbToHex(rgb), cmyk: rgbToCmyk(rgb) });
  }
  return { name, colours };
}

function parseJson(text: string): Contents | Failure {
  let value: any;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: 'This JSON file is damaged or incomplete. Save the palette again and import the new file.' };
  }
  const valid =
    typeof value.name === 'string' &&
    Array.isArray(value.swatches) &&
    value.swatches.every(
      (swatch: any) =>
        typeof swatch?.name === 'string' &&
        ['c', 'm', 'y', 'k'].every((ink) => {
          const share = swatch.cmyk?.[ink];
          return typeof share === 'number' && share >= 0 && share <= 1;
        }),
    );
  if (!valid) {
    return { error: 'This JSON file is not a palette saved from this app. Choose one that is, or use a hex list or a GIMP .gpl file.' };
  }
  return {
    name: value.name,
    colours: value.swatches.map(({ name, cmyk: { c, m, y, k } }: Colour) => ({ name, cmyk: { c, m, y, k } })),
  };
}
