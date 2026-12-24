import type { CMYK } from '../types';

export type Vec3 = [number, number, number];
/** Turn around the vertical axis, then tilt towards the viewer, in radians. */
export type View = { yaw: number; pitch: number };

/** Half the side of the picked-colour marker; the colour cube has side 1. */
export const MARKER_SIZE = 0.066;
export const MARKER_RADIUS = 0.06;
/** Sizes of the bare paper under the marker and the dark outline around that, as multiples of the marker. */
export const MARKER_PAPER = 1.22;
export const MARKER_OUTLINE = 1.33;
/** Sizes of a suggestion spot and the paper rim around it, as multiples of the marker. Both rims are equally wide. */
export const SPOT = 0.5;
export const SPOT_PAPER = SPOT + MARKER_PAPER - 1;
/** Distance from the centre to the nearest edge of the canvas: just clears the marker's outline at a cube corner. */
export const FRAME = 0.962;

export function blobPosition({ c, m, y, k }: CMYK): Vec3 {
  const lightness = (ink: number) => 1 - (ink + k - ink * k) - 0.5;
  return [lightness(c), lightness(m), lightness(y)];
}

/** The view's right, up and towards-the-viewer directions in cube space. */
export function viewAxes({ yaw, pitch }: View): [Vec3, Vec3, Vec3] {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return [
    [cy, 0, sy],
    [sy * sp, cp, -cy * sp],
    [-sy * cp, sp, cy * cp],
  ];
}

/** A colour and the point of the cube it was picked at. */
export type Spot = { cmyk: CMYK; point: Vec3 };

/** The suggestion whose spot is seen at view position (x, y). Later spots are drawn over earlier ones. */
export function pickSuggestion(suggestions: CMYK[], view: View, x: number, y: number): Spot | null {
  const [right, up] = viewAxes(view);
  const along = (axis: Vec3, point: Vec3) => axis[0] * point[0] + axis[1] * point[1] + axis[2] * point[2];
  let found: Spot | null = null;
  for (const cmyk of suggestions) {
    const point = blobPosition(cmyk);
    // The spot's mesh is a ball to within about a pixel.
    const distance = Math.hypot(along(right, point) - x, along(up, point) - y);
    if (distance <= MARKER_SIZE * SPOT_PAPER) found = { cmyk, point };
  }
  return found;
}

/**
 * The inks printed at view position (x, y) and the point of the cube seen there, or null on bare paper.
 * Each mesh prints the inks at its index, mixed as the drawing does.
 */
export function pickSpot(
  meshes: number[][],
  inks: CMYK[],
  view: View,
  x: number,
  y: number,
): Spot | null {
  const axes = viewAxes(view);
  const cmyk = { c: 0, m: 0, y: 0, k: 0 };
  let nearest = -Infinity;
  meshes.forEach((mesh, index) => {
    let front = -Infinity;
    for (let i = 0; i < mesh.length; i += 9) {
      const [a, b, c] = [i, i + 3, i + 6].map((v) =>
        axes.map((axis) => axis[0] * mesh[v] + axis[1] * mesh[v + 1] + axis[2] * mesh[v + 2]),
      );
      // Twice the areas the point makes with each side: all of one sign when it is inside.
      const area = (p: number[], q: number[]) => (p[0] - x) * (q[1] - y) - (p[1] - y) * (q[0] - x);
      const [wa, wb, wc] = [area(b, c), area(c, a), area(a, b)];
      const total = wa + wb + wc;
      if (total === 0 || Math.min(wa / total, wb / total, wc / total) < 0) continue;
      front = Math.max(front, (wa * a[2] + wb * b[2] + wc * c[2]) / total);
    }
    if (front === -Infinity) return;
    nearest = Math.max(nearest, front);
    const ink = inks[index];
    cmyk.c = Math.min(1, cmyk.c + ink.c);
    cmyk.m = Math.min(1, cmyk.m + ink.m);
    cmyk.y = Math.min(1, cmyk.y + ink.y);
    cmyk.k += ink.k * (1 - cmyk.k);
  });
  if (nearest === -Infinity) return null;
  const [right, up, towards] = axes;
  return { cmyk, point: right.map((v, i) => v * x + up[i] * y + towards[i] * nearest) as Vec3 };
}
