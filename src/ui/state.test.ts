import { afterEach, expect, test, vi } from 'vitest';
import { DB16 } from '../color';
import type { AppState } from '../types';
import { addSwatch, DEFAULT_STATE, deleteSwatch, formatColour, loadState, renameSwatch, saveState, setChannel, setHex } from './state';

const state: AppState = { ...DEFAULT_STATE, current: { c: 0.123, m: 0.456, y: 0.789, k: 0.1 } };

afterEach(() => vi.unstubAllGlobals());

function stubStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  });
}

test('changing one channel leaves the others exact', () => {
  expect(setChannel(state, 'm', 20)).toEqual({ ...state, current: { c: 0.123, m: 0.2, y: 0.789, k: 0.1 } });
});

test('a channel is rounded and limited to 0–100', () => {
  expect(setChannel(state, 'c', 150).current.c).toBe(1);
  expect(setChannel(state, 'c', -5).current.c).toBe(0);
  expect(setChannel(state, 'c', 12.6).current.c).toBe(0.13);
});

test('a valid hex sets the CMYK', () => {
  expect(setHex(state, ' #ff0000 ')).toEqual({ ...state, current: { c: 0, m: 1, y: 1, k: 0 } });
});

test('an invalid hex gives no new state', () => {
  expect(setHex(state, '#ff00')).toBeNull();
});

test('the readouts give back the typed hex and show whole numbers', () => {
  expect(formatColour(setHex(state, '#30346d')!.current)).toEqual({
    hex: '#30346d',
    rgb: 'rgb(48, 52, 109)',
    cmyk: 'cmyk(56%, 52%, 0%, 57%)',
  });
});

test('swatches can be saved, renamed and deleted', () => {
  const two = addSwatch(addSwatch(state));
  const [first, second] = two.saved;
  expect(first.cmyk).toEqual(state.current);

  const renamed = renameSwatch(two, second.id, 'Sky');
  expect(renamed.saved).toEqual([first, { ...second, name: 'Sky' }]);

  expect(deleteSwatch(renamed, first.id).saved).toEqual([{ ...second, name: 'Sky' }]);
});

test('a swatch saved after a delete gets its own id', () => {
  const two = addSwatch(addSwatch(state));
  const { saved } = addSwatch(deleteSwatch(two, two.saved[0].id));
  expect(new Set(saved.map(({ id }) => id)).size).toBe(2);
});

test('state survives a storage round trip', () => {
  stubStorage();
  expect(loadState()).toBeNull();
  const saved: AppState = {
    ...addSwatch(state),
    settings: { ...state.settings, layers: { c: true, m: false, y: true, k: false }, preset: 'riso' },
    palette: { name: 'Mine', swatches: [{ id: 'mine-1', name: 'Sky', cmyk: { c: 0.5, m: 0.1, y: 0, k: 0 } }] },
    showSuggestions: false,
  };
  saveState(saved);
  expect(loadState()).toEqual(saved);
});

const V1 = {
  current: { c: 0.1, m: 0.2, y: 0.3, k: 0.4 },
  saved: [{ id: 'swatch-1', name: 'Sky', cmyk: { c: 0.5, m: 0.1, y: 0, k: 0 } }],
  settings: { dotPitch: 8, grain: 0.1, misregister: 0.2, spin: false },
};

test('a v1 state keeps its values and gets defaults for the new parts', () => {
  stubStorage({ 'cmyk-picker/v1': JSON.stringify(V1) });
  expect(loadState()).toEqual({
    ...V1,
    settings: { ...V1.settings, layers: { c: true, m: true, y: true, k: true }, preset: 'standard' },
    palette: { name: 'DB16', swatches: DB16 },
    showSuggestions: true,
  });
});

test('a v2 state wins over the v1 state it came from', () => {
  stubStorage({ 'cmyk-picker/v1': JSON.stringify(V1) });
  saveState(state);
  expect(loadState()).toEqual(state);
});

test('a broken v1 state is refused', () => {
  stubStorage({ 'cmyk-picker/v1': JSON.stringify({ ...V1, saved: undefined }) });
  expect(loadState()).toBeNull();
});

test.each([
  ['corrupt JSON', '{"current":'],
  ['null', 'null'],
  ['a missing part', JSON.stringify({ ...state, settings: undefined })],
  ['a channel that is text', JSON.stringify({ ...state, current: { ...state.current, k: '0.1' } })],
  ['a broken swatch', JSON.stringify({ ...state, saved: [{ id: 'swatch-1', name: 'Sky' }] })],
  ['a broken setting', JSON.stringify({ ...state, settings: { ...state.settings, spin: 'yes' } })],
  ['a missing ink layer', JSON.stringify({ ...state, settings: { ...state.settings, layers: { c: true, m: true, y: true } } })],
  ['a preset that is not text', JSON.stringify({ ...state, settings: { ...state.settings, preset: 1 } })],
  ['a palette without a name', JSON.stringify({ ...state, palette: { swatches: [] } })],
  ['a broken palette swatch', JSON.stringify({ ...state, palette: { name: 'Mine', swatches: [{ id: 'a', name: 'Sky' }] } })],
  ['a showSuggestions that is text', JSON.stringify({ ...state, showSuggestions: 'yes' })],
])('loadState ignores %s', (_name, stored) => {
  stubStorage({ 'cmyk-picker/v2': stored });
  expect(loadState()).toBeNull();
});

test('storage that throws is ignored', () => {
  const refuse = () => {
    throw new Error('blocked');
  };
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
  expect(loadState()).toBeNull();
  expect(() => saveState(state)).not.toThrow();
});
