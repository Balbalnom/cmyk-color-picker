import { cmykToRgb, hexToRgb, rgbToCmyk, rgbToHex } from '../color';
import type { Finish, Swatch } from '../types';

// Formats, checked against:
// - GIMP .gpl: https://developer.gimp.org/core/standards/gpl/
// - Lospec hex export: https://lospec.com/palette-list/sweetie-16.hex (bare RRGGBB lines, CRLF)
// - Lospec .gpl export: https://lospec.com/palette-list/sweetie-16.gpl, which departs from
//   the GIMP page: CRLF, tabs, and the name in a "#Palette Name:" comment.

const MAX_COLORS = 64;

export type Palette = { name: string; swatches: Swatch[] };

type Failure = { error: string };
type Color = Omit<Swatch, 'id'>;
type Contents = { name?: string; colors: Color[] };

const FINISHES: Finish[] = ['gloss', 'matt', 'metallic'];

/** Returns undefined, which means matt, for anything that is not a finish. */
export const readFinish = (value: unknown) => FINISHES.find((finish) => finish === value);

/** Swatch names come from the file as they are: show them as text, never as HTML. */
export function parsePalette(text: string, fileName = ''): Palette | Failure {
  const start = text.trimStart();
  if (!start) return { error: 'This file is empty. Choose a file with at least one color.' };

  const lines = text.split(/\r\n|\r|\n/).map((line) => line.trim());
  const contents = /^[{[]/.test(start)
    ? parseJson(start)
    : /^GIMP Palette\s/.test(start + '\n')
      ? parseGpl(lines)
      : parseHexList(lines);
  if ('error' in contents) return contents;

  // The same color in two finishes is two colors.
  const unique = new Map<string, Color>();
  for (const color of contents.colors) {
    const { c, m, y, k } = color.cmyk;
    const key = [c, m, y, k, color.finish ?? 'matt'].join();
    if (!unique.has(key)) unique.set(key, color);
  }
  if (unique.size === 0) return { error: 'No colors were found in this file. Choose a file with at least one color.' };
  if (unique.size > MAX_COLORS) {
    return { error: `This palette has ${unique.size} colors. The most you can import is ${MAX_COLORS}, so remove some and try again.` };
  }

  // Random per import, so importing twice, or after a reload, never repeats an id.
  const batch = crypto.getRandomValues(new Uint32Array(2)).join('-');
  return {
    name: contents.name || fileName.replace(/\.[^.]*$/, '') || 'Imported palette',
    swatches: [...unique.values()].map((color, i) => ({ id: `import-${batch}-${i}`, ...color })),
  };
}

export function formatPalette(name: string, swatches: Swatch[], format: 'css' | 'json' | 'hex'): string {
  if (format === 'json') {
    // Ids are left out: they only mean something inside the app that made them.
    return JSON.stringify({ name, swatches: swatches.map(({ name, cmyk, finish }) => ({ name, cmyk, finish })) }, null, 2) + '\n';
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
  const colors: Color[] = [];
  for (const [i, line] of lines.entries()) {
    // "# " starts a comment. "#" straight before a character is a color, so a mistyped one is reported.
    if (!line || /^#(\s|$)/.test(line)) continue;
    const rgb = hexToRgb(line);
    if (!rgb) {
      return { error: `Line ${i + 1} is not a hex color like #1a2b3c. Fix it, or choose a hex list, a GIMP .gpl file or a JSON palette saved from this app.` };
    }
    colors.push({ name: rgbToHex(rgb), cmyk: rgbToCmyk(rgb) });
  }
  return { colors };
}

function parseGpl(lines: string[]): Contents | Failure {
  let name: string | undefined;
  const colors: Color[] = [];
  for (const [i, line] of lines.entries()) {
    name ??= /^(?:#Palette )?Name:(.*)/.exec(line)?.[1].trim();
    if (!line || /^(#|GIMP Palette$|Name:|Columns:)/.test(line)) continue;
    const match = /^(\d+)\s+(\d+)\s+(\d+)(?:\s+(.*))?$/.exec(line);
    const [r, g, b] = match ? match.slice(1, 4).map(Number) : [];
    if (!match || Math.max(r, g, b) > 255) {
      return { error: `Line ${i + 1} is not a GIMP palette color. It needs three numbers from 0 to 255, like "26 28 44 Night".` };
    }
    const rgb = { r, g, b };
    colors.push({ name: match[4] ?? rgbToHex(rgb), cmyk: rgbToCmyk(rgb) });
  }
  return { name, colors };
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
    colors: value.swatches.map(({ name, cmyk: { c, m, y, k }, finish }: Color) => ({
      name,
      cmyk: { c, m, y, k },
      finish: readFinish(finish),
    })),
  };
}
