/** Screen angle of each ink in radians, in C, M, Y, K order. */
export const SCREEN_ANGLES = [15, 75, 0, 45].map((degrees) => (degrees * Math.PI) / 180);

/** How far each ink's plate slips at full misregister, in CSS pixels, in C, M, Y, K order. */
export const PLATE_OFFSETS = [
  [1.6, 0.6],
  [-1.2, 1.2],
  [0.4, -1.6],
  [0, 0],
];

/** Strips a pixel is cut into. With 6, 3-pixel dots already miss the ink amount by over a point. */
const STRIPS = 8;

/**
 * How much of the pixel centred on (x, y) is covered by an ink's dots, 0–1. All lengths are
 * device pixels, and the pitch is at least 3. The pixel is a square turned along with the dot
 * grid, so its cover adds up to the ink amount even where the grid lines up with the pixels.
 * DOT_GLSL is the same function for the shader: change both together.
 */
export function dotCoverage(amount: number, x: number, y: number, angle: number, pitch: number): number {
  // The radius that covers `amount` of a cell: exact until neighbouring dots touch at π/4,
  // then a close fit up to the cell's corner. 4.675 makes the two meet; 0.7071068 is √½ rounded
  // up, so full ink leaves no gaps.
  const bare = 1 - amount;
  const radius =
    pitch * (amount < Math.PI / 4 ? Math.sqrt(amount / Math.PI) : 0.7071068 - Math.sqrt(bare / (4 + 4.675 * bare)));

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const fromDot = (v: number) => Math.abs(v - pitch * Math.floor(v / pitch) - pitch / 2);
  const u = fromDot(x * cos + y * sin);
  let cover = 0;
  for (let i = 0; i < STRIPS; i++) {
    const v = fromDot(y * cos - x * sin + (i + 0.5) / STRIPS - 0.5);
    // The strip crosses this dot, and maybe the next one along, for `halfChord` either side of its centre.
    const halfChord = Math.sqrt(Math.max(0, radius * radius - v * v));
    const here = Math.max(0, Math.min(halfChord - u + 0.5, 2 * halfChord));
    const next = Math.max(0, halfChord - (pitch - u) + 0.5);
    cover += Math.min(1, here + next);
  }
  return cover / STRIPS;
}

export const DOT_GLSL = `
float dotCoverage(float amount, vec2 p, float angle, float pitch) {
  float bare = 1.0 - amount;
  float radius = pitch * (amount < 0.7853982 ? sqrt(amount / 3.1415927) : 0.7071068 - sqrt(bare / (4.0 + 4.675 * bare)));
  float c = cos(angle), s = sin(angle);
  float u = abs(mod(p.x * c + p.y * s, pitch) - pitch / 2.0);
  float cover = 0.0;
  for (int i = 0; i < ${STRIPS}; i++) {
    float v = abs(mod(p.y * c - p.x * s + (float(i) + 0.5) / ${STRIPS}.0 - 0.5, pitch) - pitch / 2.0);
    float halfChord = sqrt(max(0.0, radius * radius - v * v));
    float here = max(0.0, min(halfChord - u + 0.5, 2.0 * halfChord));
    float next = max(0.0, halfChord - (pitch - u) + 0.5);
    cover += min(1.0, here + next);
  }
  return cover / ${STRIPS}.0;
}`;
