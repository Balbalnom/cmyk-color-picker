import { describe, expect, test } from 'vitest';
import { DB16 } from '../color';
import type { CMYK } from '../types';
import {
  FRAME,
  MARKER_OUTLINE,
  MARKER_RADIUS,
  MARKER_SIZE,
  type Vec3,
  blobPosition,
  pickMesh,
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
  const probe = [x - 0.01, y - 0.01, z, x + 0.02, y - 0.01, z, x - 0.01, y + 0.02, z];
  return pickMesh([mesh, probe], FRONT, x, y) === 0 && pickMesh([mesh, probe], BACK, -x, y) === 0;
}

const isInCube = (mesh: number[]) => mesh.every((v) => Math.abs(v) <= 0.5 + 1e-9);

test('the canvas holds the marker with its outline at a cube corner, at any angle', () => {
  const marker = roundedBoxMesh(MARKER_SIZE, MARKER_RADIUS);
  const farthest = Math.max(
    ...Array.from({ length: marker.length / 3 }, (_, i) =>
      Math.hypot(...marker.slice(3 * i, 3 * i + 3).map((v) => 0.5 + v * MARKER_OUTLINE)),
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

test('pickMesh returns the visible region nearest the viewer, and nothing on empty paper', () => {
  const regions = regionMeshes([BLACK, CYAN, WHITE].map(blobPosition));
  // From the front, white hides black on the right; from behind it is the other way round.
  expect(pickMesh(regions, FRONT, 0.3, 0)).toBe(2);
  expect(pickMesh(regions, FRONT, -0.3, 0)).toBe(1);
  expect(pickMesh(regions, BACK, -0.3, 0)).toBe(0);
  expect(pickMesh(regions, FRONT, 0.49, 0.49)).toBe(-1);

  const turned = { yaw: 0.6, pitch: 0.5 };
  const [right, up] = viewAxes(turned).map((axis) => 0.4 * (axis[1] + axis[2] - axis[0]));
  expect(pickMesh(regions, turned, right, up)).toBe(1);
  expect(pickMesh(regions, turned, 0.95, 0.95)).toBe(-1);
});
