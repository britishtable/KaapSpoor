import type { FeatureCollection, Polygon } from 'geojson';

/** Whether the point lies inside the ring (ray casting; a point on the edge may fall either way). */
export function inRing(p: number[], ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A ring's area in square degrees: only for telling a smaller area from a larger. */
export const ringArea = (ring: number[][]) =>
  Math.abs(ring.reduce((a, [x, y], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    return a + x * y2 - x2 * y;
  }, 0)) / 2;

/**
 * The smallest area in `among` whose shape holds the point, or null: the same
 * rule that files a route under an area (scripts/trails.ts), so a side of Table
 * Mountain wins over the mountain. Outer rings only; holes are ignored.
 */
export function areaAt(
  point: [lon: number, lat: number],
  shapes: FeatureCollection<Polygon, { areaId: string }>,
  among: Set<string>
): string | null {
  let best: { id: string; size: number } | null = null;
  for (const f of shapes.features) {
    const ring = f.geometry.coordinates[0];
    if (!among.has(f.properties.areaId) || !inRing(point, ring)) continue;
    const size = ringArea(ring);
    if (!best || size < best.size) best = { id: f.properties.areaId, size };
  }
  return best?.id ?? null;
}
