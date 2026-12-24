import { describe, expect, test } from 'vitest';
import { DB16 } from '../color';
import type { CMYK } from '../types';
import {
  FRAME,
  MARKER_OUTLINE,
  MARKER_RADIUS,
  MARKER_SIZE,
  PICTURE_MARGIN,
  SPOT_PAPER,
  type Vec3,
  averageColour,
  blobPosition,
  pickSpot,
  pickSuggestion,
  pictureArea,
  pictureBox,
  viewAxes,
} from './layout';
import { regionMeshes, roundedBoxMesh } from './regions';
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

const FRONT = { yaw: 0, pitch: 0 };
const BACK = { yaw: Math.PI, pitch: 0 };
const PALETTE = DB16.map(({ cmyk }) => blobPosition(cmyk));

/** Whether a mesh hides the point both from the front and from the back. */
function contains(mesh: number[], [x, y, z]: Vec3): boolean {
  const front = pickSpot([mesh], [WHITE], FRONT, x, y);
  const back = pickSpot([mesh], [WHITE], BACK, -x, y);
  return !!front && !!back && front.point[2] > z && back.point[2] < z;
}

const isInCube = (mesh: number[]) => mesh.every((v) => Math.abs(v) <= 0.5 + 1e-9);

test.each([
  ['the marker with its outline', MARKER_OUTLINE],
  ['a suggestion spot with its rim', SPOT_PAPER],
])('the canvas holds %s at a cube corner, at any angle', (_, size) => {
  const marker = roundedBoxMesh(MARKER_SIZE, MARKER_RADIUS);
  const farthest = Math.max(
    ...Array.from({ length: marker.length / 3 }, (_, i) =>
      Math.hypot(...marker.slice(3 * i, 3 * i + 3).map((v) => 0.5 + v * size)),
    ),
  );
  expect(farthest).toBeGreaterThan(0.9); // The mesh is there.
  expect(farthest).toBeLessThan(FRAME);
});

describe('regionMeshes', () => {
  test('gives points of the cube to their nearest swatch', () => {
    const regions = regionMeshes(PALETTE);
    let owned = 0;
    const steps = Array.from({ length: 7 }, (_, i) => (i + 0.47) / 7 - 0.5);
    const points = steps.flatMap((x) => steps.flatMap((y) => steps.map((z): Vec3 => [x, y, z])));
    for (const p of points) {
      const distances = PALETTE.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      const nearest = distances.indexOf(Math.min(...distances));
      const owners = regions.flatMap((mesh, i) => (contains(mesh, p) ? [i] : []));
      // Only points that the rounding cuts off, near the borders, have no owner.
      expect([[], [nearest]]).toContainEqual(owners);
      owned += owners.length;
    }
    expect(owned / points.length).toBeGreaterThan(0.75);
  });

  test('gives the whole cube to a single swatch, with rounded corners', () => {
    const [mesh] = regionMeshes([blobPosition(CYAN)]);
    expect(isInCube(mesh)).toBe(true);
    for (const p of [[0.499, 0, 0], [-0.499, 0, 0], [0, 0.499, 0], [0, 0, -0.499], [0.4, 0.4, 0.4]] as Vec3[]) {
      expect(contains(mesh, p)).toBe(true);
    }
    expect(contains(mesh, [0.49, 0.49, 0.49])).toBe(false);
  });

  test('gives a repeated position nothing and leaves the others as they were', () => {
    // The same black, mixed without the black ink.
    const black = blobPosition({ c: 1, m: 1, y: 1, k: 0 });
    const regions = regionMeshes([blobPosition(BLACK), blobPosition(CYAN), black]);
    expect(regions[2]).toEqual([]);
    expect(regions.slice(0, 2)).toEqual(regionMeshes([blobPosition(BLACK), blobPosition(CYAN)]));
  });

  test('keeps every region finite, inside the cube and present, even next to near copies', () => {
    const nearCopies = PALETTE.slice(0, 4).flatMap(([x, y, z]): Vec3[] => [
      [x + 0.004, y, z],
      [x + 0.002, y - 0.003, z],
    ]);
    for (const mesh of regionMeshes([...PALETTE, ...nearCopies])) {
      expect(mesh.length).toBeGreaterThan(0);
      expect(mesh.every(Number.isFinite) && isInCube(mesh)).toBe(true);
    }
  });
});

describe('pickSpot', () => {
  const CUBE = roundedBoxMesh(0.5, 0.1);
  const SMALL = roundedBoxMesh(0.2, 0.1);
  const expectInks = (actual: CMYK, { c, m, y, k }: CMYK) => {
    expect([actual.c, actual.m, actual.y, actual.k].map((v) => +v.toFixed(9))).toEqual([c, m, y, k]);
  };

  test('returns the inks of a single shape, counted once, and nothing on bare paper', () => {
    const ink = { c: 0.1, m: 0.2, y: 0.3, k: 0.4 };
    expectInks(pickSpot([CUBE, SMALL], [ink, BLACK], FRONT, 0.4, 0.1)!.cmyk, ink);
    expect(pickSpot([CUBE, SMALL], [ink, BLACK], FRONT, 0.6, 0.1)).toBeNull();
  });

  test('adds up C, M and Y to at most 1, and prints K only on what is still bare', () => {
    const inks = [{ c: 0.1, m: 0.7, y: 0, k: 0.5 }, { c: 0.2, m: 0.6, y: 0.3, k: 0.4 }];
    expectInks(pickSpot([CUBE, SMALL], inks, FRONT, 0.1, 0.1)!.cmyk, { c: 0.3, m: 1, y: 0.3, k: 0.7 });
  });

  test('returns the point of the front surface that is seen there, at any angle', () => {
    const view = { yaw: 0.6, pitch: 0.5 };
    const seen: Vec3 = [0.1, -0.2, 0.5];
    const [x, y] = viewAxes(view).map((axis) => axis[0] * seen[0] + axis[1] * seen[1] + axis[2] * seen[2]);
    const { point } = pickSpot([CUBE, SMALL], [CYAN, BLACK], view, x, y)!;
    point.forEach((v, i) => expect(v).toBeCloseTo(seen[i], 9));
  });
});

describe('pickSuggestion', () => {
  const view = { yaw: 0.6, pitch: 0.5 };
  const project = (p: Vec3) => viewAxes(view).map((axis) => axis[0] * p[0] + axis[1] * p[1] + axis[2] * p[2]);

  test('returns the exact colour of the spot seen there, up to the edge of its rim', () => {
    const suggestion = { c: 0.123456789, m: 0.7, y: 0.31, k: 0.2 };
    const [x, y] = project(blobPosition(suggestion));
    const radius = MARKER_SIZE * SPOT_PAPER;
    expect(pickSuggestion([WHITE, suggestion, BLACK], view, x + radius * 0.99, y)!.cmyk).toBe(suggestion);
    expect(pickSuggestion([WHITE, suggestion, BLACK], view, x + radius * 1.01, y)).toBeNull();
  });

  test('returns the spot drawn last where spots overlap', () => {
    const under = { c: 0.5, m: 0.5, y: 0.5, k: 0 };
    const over = { c: 0.51, m: 0.5, y: 0.5, k: 0 };
    const [x, y] = project(blobPosition(under));
    expect(pickSuggestion([under, over], view, x, y)!.cmyk).toBe(over);
  });
});

describe('pictures', () => {
  const STAGE = { width: 1000, height: 1000 };

  test.each([
    ['wide', { width: 4000, height: 1000 }, { x: 55, y: 389, width: 890, height: 223 }],
    ['tall', { width: 1000, height: 4000 }, { x: 389, y: 55, width: 223, height: 890 }],
    ['tiny', { width: 2, height: 2 }, { x: 55, y: 55, width: 890, height: 890 }],
    ['thread-like', { width: 4096, height: 1 }, { x: 55, y: 500, width: 890, height: 1 }],
  ])('a %s picture is shown whole and centred', (_name, picture, box) => {
    expect(pictureBox(picture, STAGE)).toEqual(box);
  });

  test('the margin has room for the whole marker at the edge of a picture', () => {
    expect(2 * FRAME * PICTURE_MARGIN).toBeGreaterThan(MARKER_SIZE * MARKER_OUTLINE);
  });

  const picture = { width: 400, height: 200 };
  const box = { x: 100, y: 300, width: 800, height: 400 };

  test('a cursor position maps to the picture pixel seen there and those under one dot', () => {
    const area = pictureArea(picture, box, 300.5, 401, 10);
    expect(area).toEqual({ x: 100, y: 50, dot: { x: 98, y: 48, width: 5, height: 5 } });
  });

  test('the dot stays inside the picture at its corners, and is never empty', () => {
    expect(pictureArea(picture, box, 100, 300, 10)!.dot).toEqual({ x: 0, y: 0, width: 3, height: 3 });
    expect(pictureArea(picture, box, 899.9, 699.9, 10)!.dot).toEqual({ x: 397, y: 197, width: 3, height: 3 });
    expect(pictureArea({ width: 2, height: 1 }, box, 899, 699, 10)!.dot).toEqual({ x: 1, y: 0, width: 1, height: 1 });
  });

  test.each([[99.9, 500], [900, 500], [500, 299.9], [500, 700]])('(%f, %f) is beside the picture', (x, y) => {
    expect(pictureArea(picture, box, x, y, 10)).toBeNull();
  });

  test('colours average, and see-through parts count as white', () => {
    // Opaque red, half see-through black, fully see-through.
    const pixels = new Uint8Array([255, 0, 0, 255, 0, 0, 0, 128, 0, 0, 0, 0]);
    expect(averageColour(pixels)).toEqual({ r: 637 / 3, g: 382 / 3, b: 382 / 3 });
  });
});
