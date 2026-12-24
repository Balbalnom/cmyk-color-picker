import type { Vec3 } from './layout';

/** The half space normal · p <= distance. */
type Plane = { normal: Vec3; distance: number };

/** Edge radius of the regions; the colour cube has side 1. */
const REGION_RADIUS = 0.14;
/** The radius may use up at most this share of the largest ball that fits in a region. */
const MAX_ROUNDNESS = 0.75;
/** Swatches closer together than this count as being at the same position. */
const SAME_POSITION = 1e-6;
/** Segments of the quarter circle that rounds an edge. */
const ARC_STEPS = 8;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** a + b * scale */
const addScaled = (a: Vec3, b: Vec3, scale: number): Vec3 => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
];
const normalize = (a: Vec3) => addScaled([0, 0, 0], a, 1 / Math.hypot(...a));

export function boxPlanes(halfSide: number): Plane[] {
  const normals: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  return normals.map((normal) => ({ normal, distance: halfSide }));
}

/** The part of a convex polygon inside a plane. */
function clip(polygon: Vec3[], { normal, distance }: Plane): Vec3[] {
  const out: Vec3[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const aOutside = dot(normal, a) - distance;
    const bOutside = dot(normal, b) - distance;
    if (aOutside <= 0) out.push(a);
    if (aOutside <= 0 !== bOutside <= 0) {
      out.push(addScaled(a, addScaled(b, a, -1), aOutside / (aOutside - bOutside)));
    }
  });
  return out;
}

/** The part of a plane that lies inside all the other planes, or an empty list if there is none. */
function faceCorners(plane: Plane, planes: Plane[]): Vec3[] {
  const { normal, distance } = plane;
  const u = normalize(cross(normal, Math.abs(normal[0]) < 0.7 ? [1, 0, 0] : [0, 1, 0]));
  const v = cross(normal, u);
  // A square on the plane, large enough to cover the whole cube, turning counter-clockwise.
  let corners = [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([a, b]) =>
    addScaled(addScaled(addScaled([0, 0, 0], normal, distance), u, a), v, b),
  );
  for (const other of planes) if (other !== plane) corners = clip(corners, other);
  // Planes meeting in one point leave edges without length, which have no direction.
  corners = corners.filter((p, i) => Math.hypot(...addScaled(p, corners.at(i - 1)!, -1)) > 1e-9);
  return corners.length > 2 ? corners : [];
}

/** Faces of the solid inside all planes, each plane first moved inwards by inset. Empty if nothing is left. */
function solidFaces(planes: Plane[], inset: number): { normal: Vec3; corners: Vec3[] }[] {
  const moved = planes.map(({ normal, distance }) => ({ normal, distance: distance - inset }));
  return moved
    .map((plane) => ({ normal: plane.normal, corners: faceCorners(plane, moved) }))
    .filter(({ corners }) => corners.length > 0);
}

/**
 * Triangles of the solid inside the planes with its edges and corners rounded, or none if no ball
 * of that radius fits. The planes are moved inwards by the radius, then every point grows into a ball.
 * Each face draws its share: itself moved out again, quarter cylinders along its edges and ball pieces
 * at its corners. The shares of neighbouring faces overlap inside the solid.
 */
function roundedMesh(planes: Plane[], radius: number): number[] {
  const mesh: number[] = [];
  for (const { normal, corners } of solidFaces(planes, radius)) {
    const outwards = corners.map((p, i) =>
      normalize(cross(addScaled(corners[(i + 1) % corners.length], p, -1), normal)),
    );
    /** The point above a corner, turned from the face's normal towards two edge directions. */
    const point = (corner: number, a: Vec3, aStep: number, b: Vec3, bStep: number) => {
      const direction = addScaled(addScaled([0, 0, 0], normal, ARC_STEPS - aStep - bStep), a, aStep);
      return addScaled(corners[corner], normalize(addScaled(direction, b, bStep)), radius);
    };
    corners.forEach((_, i) => {
      const next = (i + 1) % corners.length;
      const along = outwards[i];
      const before = outwards.at(i - 1)!;
      if (i > 1) for (const corner of [0, i - 1, i]) mesh.push(...point(corner, along, 0, along, 0));
      for (let s = 0; s < ARC_STEPS; s++) {
        const [a, b, c, d] = [
          point(i, along, s, along, 0),
          point(i, along, s + 1, along, 0),
          point(next, along, s + 1, along, 0),
          point(next, along, s, along, 0),
        ];
        mesh.push(...a, ...b, ...c, ...a, ...c, ...d);
        for (let t = 0; s + t < ARC_STEPS; t++) {
          const [e, f] = [point(i, before, s + 1, along, t), point(i, before, s, along, t + 1)];
          mesh.push(...point(i, before, s, along, t), ...e, ...f);
          if (s + t < ARC_STEPS - 1) mesh.push(...e, ...point(i, before, s + 1, along, t + 1), ...f);
        }
      }
    });
  }
  return mesh;
}

/** Triangles of a rounded box around the origin. */
export const roundedBoxMesh = (halfSide: number, radius: number) => roundedMesh(boxPlanes(halfSide), radius);

/** The plane halfway between two positions, facing away from p. */
export function planeBetween(p: Vec3, q: Vec3): Plane {
  const normal = normalize(addScaled(q, p, -1));
  return { normal, distance: (dot(normal, p) + dot(normal, q)) / 2 };
}

/** Triangles of the rounded solid inside the planes, less round if the solid is thin. */
export function regionMesh(planes: Plane[]): number[] {
  let radius = REGION_RADIUS;
  while (radius > SAME_POSITION / 10 && solidFaces(planes, radius / MAX_ROUNDNESS).length === 0) radius *= 0.8;
  return roundedMesh(planes, radius);
}

/** The meshes of the last division by their planes. Most of them stay the same when one position comes or goes. */
let lastMeshes = new Map<string, number[]>();

/**
 * Divides the colour cube: the triangles of the rounded part nearer to each position than to any other.
 * A repeated position gets none.
 */
export function regionMeshes(positions: Vec3[]): number[][] {
  const distanceBetween = (a: Vec3, b: Vec3) => Math.hypot(...addScaled(a, b, -1));
  const isFirst = positions.map((p, i) => !positions.slice(0, i).some((q) => distanceBetween(p, q) < SAME_POSITION));
  const meshes = new Map<string, number[]>();
  const regions = positions.map((p, i) => {
    if (!isFirst[i]) return [];
    const planes = boxPlanes(0.5);
    // Nearest first, so that far planes are soon seen to miss the region. Leaving those out also keeps
    // the rounded shape: every ball that fits in the region is inside them too.
    const others = positions
      .filter((_, j) => j !== i && isFirst[j])
      .sort((a, b) => distanceBetween(a, p) - distanceBetween(b, p));
    for (const q of others) {
      const plane = planeBetween(p, q);
      if (faceCorners(plane, planes).length > 0) planes.push(plane);
    }
    const key = JSON.stringify(planes);
    const mesh = lastMeshes.get(key) ?? regionMesh(planes);
    meshes.set(key, mesh);
    return mesh;
  });
  lastMeshes = meshes;
  return regions;
}
