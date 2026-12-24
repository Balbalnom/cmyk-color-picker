/** Screen angle of each ink in radians, in C, M, Y, K order. */
export const SCREEN_ANGLES = [15, 75, 0, 45].map((degrees) => (degrees * Math.PI) / 180);

/** How far each ink's plate slips at full misregister, in CSS pixels, in C, M, Y, K order. */
export const PLATE_OFFSETS = [
  [1.6, 0.6],
  [-1.2, 1.2],
  [0.4, -1.6],
  [0, 0],
];

/**
 * How much of the point (x, y) is covered by an ink's dots, 0–1. All lengths are device pixels.
 * DOT_GLSL is the same function for the shader: change both together.
 */
export function dotCoverage(amount: number, x: number, y: number, angle: number, pitch: number): number {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const u = (x * cos + y * sin) / pitch;
  const v = (y * cos - x * sin) / pitch;
  const distance = Math.hypot(u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5) * pitch;

  // The radius that covers `amount` of a cell: exact until neighbouring dots touch at π/4,
  // then a close fit up to the cell's corner.
  const radius = amount < Math.PI / 4 ? Math.sqrt(amount / Math.PI) : Math.SQRT1_2 - Math.sqrt((1 - amount) / 5);
  // The edge is one pixel wide. Near 0 and 1 it moves by half a pixel, so no ink leaves
  // the paper bare and full ink leaves no gaps.
  const edgeShift = (2 * amount - 1) ** 3 / 2;
  return Math.min(1, Math.max(0, radius * pitch - distance + edgeShift + 0.5));
}

export const DOT_GLSL = `
float dotCoverage(float amount, vec2 p, float angle, float pitch) {
  float c = cos(angle), s = sin(angle);
  vec2 cell = fract(vec2(p.x * c + p.y * s, p.y * c - p.x * s) / pitch) - 0.5;
  float radius = amount < 0.7853982 ? sqrt(amount / 3.1415927) : 0.7071068 - sqrt((1.0 - amount) / 5.0);
  float t = 2.0 * amount - 1.0;
  return clamp((radius - length(cell)) * pitch + t * t * t / 2.0 + 0.5, 0.0, 1.0);
}`;
