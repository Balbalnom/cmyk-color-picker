import { expect, test } from 'vitest';
import type { Vec3 } from './layout';
import { boxPlanes, planeBetween, regionMesh, regionMeshes } from './regions';

let seed = 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const randomPosition = (): Vec3 => [random() - 0.5, random() - 0.5, random() - 0.5];
const shifted = ([x, y, z]: Vec3, by: number): Vec3 => [x + by, y - by, z + by / 2];

const DIRECTIONS = Array.from({ length: 60 }, randomPosition);

/** How far a mesh reaches in each direction. For a convex solid, these heights describe its shape. */
const reach = (mesh: number[]) =>
  DIRECTIONS.map(([x, y, z]) => {
    let farthest = -Infinity;
    for (let i = 0; i < mesh.length; i += 3) {
      farthest = Math.max(farthest, mesh[i] * x + mesh[i + 1] * y + mesh[i + 2] * z);
    }
    return farthest;
  });

/** Compares with regions built from scratch and cut by every other position. */
function expectSameShapes(positions: Vec3[], repeated: number[] = []) {
  regionMeshes(positions).forEach((mesh, i) => {
    if (repeated.includes(i)) return expect(mesh).toEqual([]);
    const others = positions.filter((_, j) => j !== i && !repeated.includes(j));
    const expected = regionMesh([...boxPlanes(0.5), ...others.map((q) => planeBetween(positions[i], q))]);
    expect(mesh.length).toBe(expected.length);
    const heights = reach(expected);
    reach(mesh).forEach((height, d) => expect(Math.abs(height - heights[d])).toBeLessThan(1e-9));
  });
}

test('regions keep their shape when far positions are skipped and earlier regions are reused', () => {
  const spread = Array.from({ length: 30 }, randomPosition);
  const near = [0.01, 1e-3, 1e-5].map((by, i) => shifted(spread[i], by));
  const copy = shifted(spread[5], 1e-7);
  const all = [...spread, ...near];

  expectSameShapes(spread);
  expectSameShapes(all);
  expectSameShapes([...all, copy], [all.length]);
  // Without the original, the copy gets the region.
  expectSameShapes([...all.filter((p) => p !== spread[5]), copy]);
  expectSameShapes(spread.slice(3));
});
