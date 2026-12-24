import { cmykToRgb, DB16, hexToRgb, rgbToCmyk, rgbToHex } from '../color';
import { DEFAULT_SETTINGS } from '../inks';
import { readFinish } from '../palette';
import type { AppState, CMYK, Swatch } from '../types';

const STORAGE_KEY = 'cmyk-picker/v2';
/** Has no palette, showSuggestions, layers or preset. */
const V1_STORAGE_KEY = 'cmyk-picker/v1';

export const DEFAULT_STATE: AppState = {
  current: { c: 0.75, m: 0.5, y: 0, k: 0.37 },
  finish: 'matt',
  saved: [],
  settings: DEFAULT_SETTINGS,
  palette: { name: 'DB16', swatches: DB16 },
  showSuggestions: true,
};

/** percent is what the user entered; it is rounded and limited to 0–100. */
export function setChannel(state: AppState, channel: keyof CMYK, percent: number): AppState {
  const value = Math.min(100, Math.max(0, Math.round(percent))) / 100;
  return { ...state, current: { ...state.current, [channel]: value } };
}

/** Returns null when the text is not a hex color. */
export function setHex(state: AppState, text: string): AppState | null {
  const rgb = hexToRgb(text.trim());
  return rgb && { ...state, current: rgbToCmyk(rgb) };
}

export function addSwatch(state: AppState): AppState {
  // Random, so that two tabs never use the same id, and a deleted swatch's id never comes back.
  const id = `swatch-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`;
  const swatch = { id, name: formatColor(state.current).hex, cmyk: state.current, finish: state.finish };
  return { ...state, saved: [...state.saved, swatch] };
}

export function renameSwatch(state: AppState, id: string, name: string): AppState {
  return { ...state, saved: state.saved.map((swatch) => (swatch.id === id ? { ...swatch, name } : swatch)) };
}

export function deleteSwatch(state: AppState, id: string): AppState {
  return { ...state, saved: state.saved.filter((swatch) => swatch.id !== id) };
}

export const toPercent = (value: number) => Math.round(value * 100);

export function formatColor(cmyk: CMYK) {
  const hex = rgbToHex(cmykToRgb(cmyk));
  // Read back from the hex so both readouts round the same way.
  const { r, g, b } = hexToRgb(hex)!;
  const { c, m, y, k } = cmyk;
  return {
    hex,
    rgb: `rgb(${r}, ${g}, ${b})`,
    cmyk: `cmyk(${[c, m, y, k].map((value) => `${toPercent(value)}%`).join(', ')})`,
  };
}

/**
 * Puts what this tab changed since `seen`, the state it last read or wrote, on top of what is stored now.
 * Only the saved swatches and the palette are shared; the rest stays this tab's own.
 */
export function mergeShared(mine: AppState, seen: AppState, stored: AppState): AppState {
  const find = (state: AppState, id: string) => state.saved.find((swatch) => swatch.id === id);
  const kept = stored.saved.flatMap((swatch) => {
    const before = find(seen, swatch.id);
    if (!before) return swatch;
    const now = find(mine, swatch.id);
    if (!now) return [];
    return now.name === before.name ? swatch : now;
  });
  const added = mine.saved.filter(({ id }) => !find(seen, id));
  return {
    ...mine,
    saved: [...kept, ...added],
    palette: mine.palette === seen.palette ? stored.palette : mine.palette,
  };
}

export function loadState(): AppState | null {
  return readState(STORAGE_KEY) ?? readState(V1_STORAGE_KEY);
}

/** Returns false when storage is blocked or full: the picker still works, it just does not remember. */
export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Keeps every valid part and uses the default for the rest. Returns null when no part is valid. */
function readState(key: string): AppState | null {
  let value: any;
  try {
    value = JSON.parse(localStorage.getItem(key)!);
  } catch {
    return null;
  }
  let readable = false;
  function or<T>(part: T | undefined, fallback: T): T {
    if (part === undefined) return fallback;
    readable = true;
    return part;
  }

  const { current, finish, saved, settings, palette, showSuggestions } = DEFAULT_STATE;
  const { layers } = settings;
  const stored = value?.settings;
  const swatches = readSwatches(value?.palette?.swatches);
  const state: AppState = {
    current: or(readCmyk(value?.current), current),
    finish: or(readFinish(value?.finish), finish),
    saved: or(readSwatches(value?.saved), saved),
    // The ranges are those of the sliders in settings.ts.
    settings: {
      dotPitch: or(readNumber(stored?.dotPitch, 3, 12), settings.dotPitch),
      grain: or(readNumber(stored?.grain, 0, 1), settings.grain),
      misregister: or(readNumber(stored?.misregister, 0, 1), settings.misregister),
      spin: or(readFlag(stored?.spin), settings.spin),
      layers: {
        c: or(readFlag(stored?.layers?.c), layers.c),
        m: or(readFlag(stored?.layers?.m), layers.m),
        y: or(readFlag(stored?.layers?.y), layers.y),
        k: or(readFlag(stored?.layers?.k), layers.k),
      },
      preset: or(readText(stored?.preset), settings.preset),
    },
    // Without its colors a palette's name means nothing, and DB16 would be the wrong name for other colors.
    palette: or(swatches && { name: readText(value.palette.name) ?? 'Imported palette', swatches }, palette),
    showSuggestions: or(readFlag(value?.showSuggestions), showSuggestions),
  };
  return readable ? state : null;
}

const readFlag = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
const readText = (value: unknown) => (typeof value === 'string' ? value : undefined);
const readNumber = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined;

function readCmyk(value: any): CMYK | undefined {
  const [c, m, y, k] = ['c', 'm', 'y', 'k'].map((ink) => readNumber(value?.[ink], 0, 1));
  if (c === undefined || m === undefined || y === undefined || k === undefined) return;
  return { c, m, y, k };
}

/** Drops broken swatches. Returns undefined when that leaves none. */
function readSwatches(value: unknown): Swatch[] | undefined {
  if (!Array.isArray(value)) return;
  const swatches = new Map<string, Swatch>();
  for (const swatch of value) {
    let id = readText(swatch?.id);
    const name = readText(swatch?.name);
    const cmyk = readCmyk(swatch?.cmyk);
    if (id === undefined || name === undefined || !cmyk) continue;
    // Not random: every read, in every tab, must give a repeated id the same new one.
    while (swatches.has(id)) id += '-2';
    swatches.set(id, { id, name, cmyk, finish: readFinish(swatch.finish) });
  }
  return value.length && !swatches.size ? undefined : [...swatches.values()];
}
