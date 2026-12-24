import { expect, test } from 'vitest';
import * as color from './color';
import { DEFAULT_SETTINGS, INKS } from './inks';
import * as render from './render';
import * as ui from './ui';

// Checks only the shared contract between the modules.
test('modules export the agreed names', () => {
  expect(color).toMatchObject({
    rgbToCmyk: expect.any(Function),
    cmykToRgb: expect.any(Function),
    cmykToScreenRgb: expect.any(Function),
    hexToRgb: expect.any(Function),
    rgbToHex: expect.any(Function),
    DB16: expect.any(Array),
  });
  expect(render.createStage).toBeTypeOf('function');
  expect(ui).toMatchObject({
    mountControls: expect.any(Function),
    loadState: expect.any(Function),
    saveState: expect.any(Function),
  });
});

test('inks and default settings hold the starting values', () => {
  expect(INKS).toEqual({
    c: { r: 40, g: 200, b: 228 },
    m: { r: 228, g: 40, b: 176 },
    y: { r: 242, g: 226, b: 28 },
    k: { r: 21, g: 19, b: 26 },
    paper: { r: 217, g: 217, b: 215 },
  });
  expect(DEFAULT_SETTINGS).toEqual({
    dotPitch: 5,
    grain: 0.35,
    misregister: 0.3,
    spin: true,
    layers: { c: true, m: true, y: true, k: true },
    preset: 'standard',
  });
});
