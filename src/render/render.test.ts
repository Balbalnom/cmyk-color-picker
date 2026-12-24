import { describe, expect, test } from 'vitest';
import type { CMYK, Swatch } from '../types';
import { BLOB_SIZE, blobPosition, pickBlob, viewAxes } from './layout';
import { SCREEN_ANGLES, dotCoverage } from './screen';

const PITCH = 5;

/** Coverage at sample points spread over a page area 12 dots wide. */
function samples(amount: number, angle: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < 12 * PITCH; x += 0.5) {
    for (let y = 0; y < 12 * PITCH; y += 0.5) out.push(dotCoverage(amount, x, y, angle, PITCH));
  }
  return out;
}

describe('dot screen', () => {
  test.each(SCREEN_ANGLES)('no ink is bare and full ink is solid at %f rad', (angle) => {
    expect(Math.max(...samples(0, angle))).toBe(0);
    expect(Math.min(...samples(1, angle))).toBe(1);
  });

  test.each([0.25, 0.5, 0.75])('average coverage matches an ink amount of %f', (amount) => {
    for (const angle of SCREEN_ANGLES) {
      const all = samples(amount, angle);
      const mean = all.reduce((sum, v) => sum + v, 0) / all.length;
      expect(Math.abs(mean - amount)).toBeLessThan(0.08);
    }
  });
});

const WHITE: CMYK = { c: 0, m: 0, y: 0, k: 0 };
const BLACK: CMYK = { c: 0, m: 0, y: 0, k: 1 };
const CYAN: CMYK = { c: 1, m: 0, y: 0, k: 0 };

test('blobs sit at their place in the colour cube', () => {
  expect(blobPosition(WHITE)).toEqual([0.5, 0.5, 0.5]);
  expect(blobPosition(BLACK)).toEqual([-0.5, -0.5, -0.5]);
  expect(blobPosition(CYAN)).toEqual([-0.5, 0.5, 0.5]);
});

describe('pickBlob', () => {
  const swatch = (id: string, cmyk: CMYK): Swatch => ({ id, name: id, cmyk });
  const front = { yaw: 0, pitch: 0 };

  test('finds the blob under a point in a turned view, and nothing on empty paper', () => {
    const view = { yaw: 0.6, pitch: 0.5 };
    const swatches = [swatch('black', BLACK), swatch('cyan', CYAN)];
    const [right, up] = viewAxes(view).map((axis) =>
      blobPosition(CYAN).reduce((sum, v, i) => sum + v * axis[i], 0),
    );
    expect(pickBlob(swatches, view, right, up)).toBe('cyan');
    expect(pickBlob(swatches, view, 1.1, 1.1)).toBeNull();
  });

  test('takes the one nearest the viewer when blobs overlap, in any order', () => {
    // From the front, white hides yellow.
    const stack = [swatch('yellow', { c: 0, m: 0, y: 1, k: 0 }), swatch('white', WHITE)];
    expect(pickBlob(stack, front, 0.5, 0.5)).toBe('white');
    expect(pickBlob(stack.reverse(), front, 0.5, 0.5)).toBe('white');
  });

  test('misses beside a rounded corner', () => {
    const corner = 0.5 + BLOB_SIZE * 0.95;
    expect(pickBlob([swatch('white', WHITE)], front, corner, 0.5)).toBe('white');
    expect(pickBlob([swatch('white', WHITE)], front, corner, corner)).toBeNull();
  });
});
