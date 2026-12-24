import { afterEach, expect, test, vi } from 'vitest';
import { DB16 } from '../color';
import type { AppState } from '../types';
import { addSwatch, DEFAULT_STATE, deleteSwatch, formatColor, loadState, mergeShared, renameSwatch, saveState, setChannel, setHex } from './state';

const state: AppState = { ...DEFAULT_STATE, current: { c: 0.123, m: 0.456, y: 0.789, k: 0.1 }, finish: 'metallic' };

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
  expect(formatColor(setHex(state, '#30346d')!.current)).toEqual({
    hex: '#30346d',
    rgb: 'rgb(48, 52, 109)',
    cmyk: 'cmyk(56%, 52%, 0%, 57%)',
  });
});

test('swatches can be saved, renamed and deleted', () => {
  const two = addSwatch(addSwatch(state));
  const [first, second] = two.saved;
  expect(first).toMatchObject({ cmyk: state.current, finish: 'metallic' });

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
    finish: 'matt',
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

const [first, second] = addSwatch(addSwatch(state)).saved;
/** Nothing in it is a default, so a lost part shows. */
const FULL: AppState = {
  current: state.current,
  finish: state.finish,
  saved: [first, second],
  settings: { dotPitch: 8, grain: 0.1, misregister: 0.2, spin: false, layers: { c: false, m: false, y: false, k: false }, preset: 'riso' },
  palette: { name: 'Mine', swatches: [{ ...first, id: 'mine-1' }, { ...second, id: 'mine-2' }] },
  showSuggestions: false,
};
const { settings, palette } = FULL;

test.each<[string, object, Partial<AppState>]>([
  ['missing setting', { settings: { ...settings, spin: undefined } }, { settings: { ...settings, spin: true } }],
  ['setting that is text', { settings: { ...settings, grain: '0.1' } }, { settings: { ...settings, grain: 0.35 } }],
  ['missing ink layer', { settings: { ...settings, layers: { ...settings.layers, k: undefined } } }, { settings: { ...settings, layers: { ...settings.layers, k: true } } }],
  ['missing group of settings', { settings: undefined }, { settings: DEFAULT_STATE.settings }],
  ['current color', { current: { ...state.current, k: '0.1' } }, { current: DEFAULT_STATE.current }],
  ['unknown finish', { finish: 'satin' }, { finish: 'matt' }],
  // A swatch without a finish is matt.
  ['unknown swatch finish', { saved: [{ ...first, finish: 'satin' }, second] }, { saved: [{ ...first, finish: undefined }, second] }],
  ['saved swatch', { saved: [{ id: 'a', name: 'Sky' }, null, second] }, { saved: [second] }],
  ['palette swatch', { palette: { name: 'Mine', swatches: [null, second] } }, { palette: { name: 'Mine', swatches: [second] } }],
  ['palette name', { palette: { ...palette, name: 1 } }, { palette: { ...palette, name: 'Imported palette' } }],
  ['whole palette', { palette: { name: 'Mine', swatches: [null] } }, { palette: DEFAULT_STATE.palette }],
])('one broken part costs nothing else: %s', (_name, damage, repaired) => {
  stubStorage({ 'cmyk-picker/v1': JSON.stringify(V1), 'cmyk-picker/v2': JSON.stringify({ ...FULL, ...damage }) });
  expect(loadState()).toEqual({ ...FULL, ...repaired });
});

test.each(['{"current":', 'null', '{}', '{"saved":[null]}'])('v1 is used when nothing in v2 can be read: %s', (stored) => {
  stubStorage({ 'cmyk-picker/v2': stored });
  expect(loadState()).toBeNull();
  stubStorage({ 'cmyk-picker/v1': JSON.stringify(V1), 'cmyk-picker/v2': stored });
  expect(loadState()?.saved).toEqual(V1.saved);
});

test('impossible values are limited to their ranges', () => {
  const wild = { c: 7, m: -1, y: 0.5, k: 1.01 };
  const limited = { c: 1, m: 0, y: 0.5, k: 1 };
  stubStorage({
    'cmyk-picker/v2': JSON.stringify({
      ...FULL,
      current: wild,
      saved: [{ ...first, cmyk: wild }],
      settings: { ...settings, dotPitch: 0, grain: 35, misregister: -1 },
    }),
  });
  expect(loadState()).toEqual({
    ...FULL,
    current: limited,
    saved: [{ ...first, cmyk: limited }],
    settings: { ...settings, dotPitch: 3, grain: 1, misregister: 0 },
  });
});

test('repeated ids get new ones, the same on every read', () => {
  const names = ['One', 'Two', 'Three'];
  stubStorage({ 'cmyk-picker/v2': JSON.stringify({ ...FULL, saved: names.map((name) => ({ ...first, name })) }) });
  const { saved } = loadState()!;
  expect(saved.map(({ name }) => name)).toEqual(names);
  expect(new Set(saved.map(({ id }) => id)).size).toBe(3);
  expect(loadState()!.saved).toEqual(saved);
});

test('a change is made to what other tabs stored, not to an old copy', () => {
  const [third] = addSwatch({ ...state, finish: 'gloss' }).saved;
  const renamed = { ...second, name: 'Sky' };
  // Another tab deleted the first swatch, saved a third one and imported a palette.
  const stored: AppState = { ...DEFAULT_STATE, finish: 'gloss', saved: [second, third], palette };
  const seen = { ...state, saved: [first, second] };

  const toggled = { ...seen, showSuggestions: false };
  expect(mergeShared(toggled, seen, stored)).toEqual({ ...toggled, saved: [second, third], palette });

  const added = addSwatch(seen);
  expect(mergeShared(added, seen, stored).saved).toEqual([second, third, added.saved[2]]);
  expect(mergeShared(renameSwatch(seen, second.id, 'Sky'), seen, stored).saved).toEqual([renamed, third]);
  expect(mergeShared(deleteSwatch(seen, second.id), seen, stored).saved).toEqual([third]);
  expect(mergeShared(seen, seen, { ...stored, saved: [renamed] }).saved).toEqual([renamed]);

  const own = { name: 'Own', swatches: [first] };
  expect(mergeShared({ ...seen, palette: own }, seen, stored).palette).toBe(own);
});

test('storage that throws is ignored', () => {
  const refuse = () => {
    throw new Error('blocked');
  };
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
  expect(loadState()).toBeNull();
  expect(saveState(state)).toBe(false);
});
