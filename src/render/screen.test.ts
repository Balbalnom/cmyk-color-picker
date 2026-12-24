import { expect, test } from 'vitest';
import { SCREEN_ANGLES, dotCoverage } from './screen';

const SIZE = 120;
/** Fades out to the sides, so that dots cut off by the border do not sway the average. Adds up to 1. */
const WINDOW = Array.from({ length: SIZE }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / SIZE) ** 2 / (SIZE / 2));

/** The average cover of a page's pixels, with the dot grid moved up or down by a part of a pixel. */
function averageCover(amount: number, angle: number, pitch: number, shift: number): number {
  let sum = 0;
  if (angle === 0) {
    // Whole pitches line up with the pixels here, so one cell is the whole page.
    for (let x = 0; x < pitch; x++) {
      for (let y = 0; y < pitch; y++) sum += dotCoverage(amount, x, y + shift, angle, pitch);
    }
    return sum / pitch ** 2;
  }
  for (let x = 0; x < SIZE; x++) {
    for (let y = 0; y < SIZE; y++) {
      sum += WINDOW[x] * WINDOW[y] * dotCoverage(amount, x, y + shift, angle, pitch);
    }
  }
  return sum;
}

const AMOUNTS = [0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.6, 0.72, 0.78, 0.79, 0.82, 0.9, 0.95, 0.98];

test.each(SCREEN_ANGLES)('dots cover as much paper as the ink amount at %f rad', (angle) => {
  // Where the grid falls on the pixels only matters when the two line up. There the average repeats
  // every eighth of a pixel, the height of a strip.
  const shifts = angle === 0 ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i / 64) : [0];
  for (const pitch of [3, 4, 5, 6, 10, 24]) {
    for (const amount of AMOUNTS) {
      for (const shift of shifts) {
        const error = Math.abs(averageCover(amount, angle, pitch, shift) - amount);
        expect(error, `${amount} at ${pitch} px, moved by ${shift}`).toBeLessThan(0.01);
      }
    }
  }
});

test('no ink is exactly bare, full ink exactly solid, and more ink never covers less', () => {
  // At (0, 0.4375) a strip runs exactly through the corner between four dots, the last place to fill.
  const points = [0, 0.4375, 1.3, 2.5, 7.1].flatMap((x) => [0, 0.4375, 1.7, 2.5, 6.2].map((y) => [x, y]));
  // The radius changes formula at π/4, so the two sides of it are compared too.
  const amounts = [...Array.from({ length: 1001 }, (_, i) => i / 1000), Math.PI / 4 - 1e-9, Math.PI / 4].sort();
  for (const angle of SCREEN_ANGLES) {
    for (const pitch of [3, 5, 7.5, 24]) {
      for (const [x, y] of points) {
        let last = dotCoverage(0, x, y, angle, pitch);
        expect(last).toBe(0);
        for (const amount of amounts) {
          const cover = dotCoverage(amount, x, y, angle, pitch);
          if (cover < last) expect.fail(`${amount} covers less at ${x}, ${y}, ${angle} rad, ${pitch} px`);
          last = cover;
        }
        expect(last).toBe(1);
      }
    }
  }
});
