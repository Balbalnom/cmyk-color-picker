import type { CMYK, Swatch } from '../types';

export type Vec3 = [number, number, number];
/** Turn around the vertical axis, then tilt towards the viewer, in radians. */
export type View = { yaw: number; pitch: number };

/** Half the side of a blob; the colour cube has side 1. */
export const BLOB_SIZE = 0.2;
/** Corner radius as a share of the half side. */
export const BLOB_ROUNDNESS = 0.6;
export const CURRENT_SCALE = 1.6;
/** Distance from the centre to the nearest edge of the canvas: just clears the current blob at a cube corner. */
export const FRAME = 1.28;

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

/** Triangles of a rounded box with half side 1, counter-clockwise seen from outside. */
export function roundedBoxMesh(): Float32Array<ArrayBuffer> {
  const inner = 1 - BLOB_ROUNDNESS;
  const cornerSteps = 6;
  // Positions along a face edge: evenly spaced angles in each corner, one flat span between.
  const corner = Array.from(
    { length: cornerSteps + 1 },
    (_, i) => inner + BLOB_ROUNDNESS * Math.tan((i / cornerSteps) * (Math.PI / 4)),
  );
  const steps = [...corner.map((s) => -s).reverse(), ...corner];

  const vertices: number[] = [];
  const addVertex = (axis: number, side: number, a: number, b: number) => {
    const p = [0, 0, 0];
    p[axis] = side;
    p[(axis + 1) % 3] = a * side;
    p[(axis + 2) % 3] = b;
    const core = p.map((v) => Math.min(inner, Math.max(-inner, v)));
    const out = p.map((v, i) => v - core[i]);
    const length = Math.hypot(...out);
    vertices.push(...core.map((v, i) => v + (out[i] / length) * BLOB_ROUNDNESS));
  };
  for (const axis of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      for (let i = 1; i < steps.length; i++) {
        for (let j = 1; j < steps.length; j++) {
          const [a0, a1, b0, b1] = [steps[i - 1], steps[i], steps[j - 1], steps[j]];
          for (const [a, b] of [[a0, b0], [a1, b0], [a1, b1], [a0, b0], [a1, b1], [a0, b1]]) {
            addVertex(axis, side, a, b);
          }
        }
      }
    }
  }
  return new Float32Array(vertices);
}

/** Id of the blob nearest the viewer at view position (x, y), found by stepping a ray towards it. */
export function pickBlob(swatches: Swatch[], view: View, x: number, y: number): string | null {
  const [right, up, toViewer] = viewAxes(view);
  const radius = BLOB_SIZE * BLOB_ROUNDNESS;
  const inner = BLOB_SIZE - radius;
  let nearest = -2;
  let id: string | null = null;
  for (const swatch of swatches) {
    const centre = blobPosition(swatch.cmyk);
    for (let depth = 2; depth > nearest; ) {
      const outside = centre.map((c, i) =>
        Math.max(0, Math.abs(right[i] * x + up[i] * y + toViewer[i] * depth - c) - inner),
      );
      const distance = Math.hypot(...outside) - radius;
      if (distance < 0.001) {
        nearest = depth;
        id = swatch.id;
        break;
      }
      depth -= distance;
    }
  }
  return id;
}
