import { cmykToRgb, DB16, hexToRgb, rgbToCmyk, rgbToHex } from '../color';
import { DEFAULT_SETTINGS } from '../inks';
import type { AppState, CMYK } from '../types';

const STORAGE_KEY = 'cmyk-picker/v2';
/** Has no palette, showSuggestions, layers or preset. */
const V1_STORAGE_KEY = 'cmyk-picker/v1';

export const DEFAULT_STATE: AppState = {
  current: { c: 0.75, m: 0.5, y: 0, k: 0.37 },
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

/** Returns null when the text is not a hex colour. */
export function setHex(state: AppState, text: string): AppState | null {
  const rgb = hexToRgb(text.trim());
  return rgb && { ...state, current: rgbToCmyk(rgb) };
}

export function addSwatch(state: AppState): AppState {
  let n = state.saved.length + 1;
  while (state.saved.some(({ id }) => id === `swatch-${n}`)) n++;
  const swatch = { id: `swatch-${n}`, name: formatColour(state.current).hex, cmyk: state.current };
  return { ...state, saved: [...state.saved, swatch] };
}

export function renameSwatch(state: AppState, id: string, name: string): AppState {
  return { ...state, saved: state.saved.map((swatch) => (swatch.id === id ? { ...swatch, name } : swatch)) };
}

export function deleteSwatch(state: AppState, id: string): AppState {
  return { ...state, saved: state.saved.filter((swatch) => swatch.id !== id) };
}

export const toPercent = (value: number) => Math.round(value * 100);

export function formatColour(cmyk: CMYK) {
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

export function loadState(): AppState | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const value: unknown = stored ? JSON.parse(stored) : fromV1(JSON.parse(localStorage.getItem(V1_STORAGE_KEY)!));
    return isAppState(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is blocked or full: the picker still works, it just does not remember.
  }
}

function fromV1(value: any) {
  const { palette, showSuggestions } = DEFAULT_STATE;
  const { layers, preset } = DEFAULT_SETTINGS;
  return { ...value, palette, showSuggestions, settings: { ...value.settings, layers, preset } };
}

// Property reads on null throw, which loadState treats as a wrong shape.
function isAppState(value: any): value is AppState {
  const { current, saved, settings, palette, showSuggestions } = value;
  const { c, m, y, k } = settings.layers;
  return (
    isCmyk(current) &&
    isSwatches(saved) &&
    [settings.dotPitch, settings.grain, settings.misregister].every(Number.isFinite) &&
    typeof settings.preset === 'string' &&
    typeof palette.name === 'string' &&
    isSwatches(palette.swatches) &&
    [settings.spin, c, m, y, k, showSuggestions].every((flag) => typeof flag === 'boolean')
  );
}

function isSwatches(value: any): boolean {
  return (
    Array.isArray(value) &&
    value.every(({ id, name, cmyk }) => typeof id === 'string' && typeof name === 'string' && isCmyk(cmyk))
  );
}

function isCmyk({ c, m, y, k }: any): boolean {
  return [c, m, y, k].every(Number.isFinite);
}
