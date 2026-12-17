import { describe, expect, it } from 'vitest';
import { onDot, POINTER_OWNERS } from './area-layers';

/** A map whose style has `layers`, and whose drawn features at any point are on `hit`. */
const fakeMap = (layers: string[], hit: string[]) =>
  ({
    getLayer: (id: string) => (layers.includes(id) ? {} : undefined),
    queryRenderedFeatures: (_p: unknown, o: { layers: string[] }) => {
      for (const id of o.layers) if (!layers.includes(id)) throw new Error(`no layer ${id}`);
      return o.layers.filter((id) => hit.includes(id)).map((id) => ({ layer: { id } }));
    }
  }) as never;

describe('what owns the pointer over a trail', () => {
  it('is a pin or cluster, as before', () => {
    expect(onDot(fakeMap(['pins', 'pins-cluster'], ['pins']), { x: 0, y: 0 })).toBe(true);
    expect(onDot(fakeMap(['pins', 'pins-cluster'], []), { x: 0, y: 0 })).toBe(false);
  });

  it.each(['hike-day-line', 'hike-warning', 'hike-night', 'hike-waypoint'])('is an open hike’s %s too', (id) => {
    expect(POINTER_OWNERS).toContain(id);
    expect(onDot(fakeMap(['pins', 'pins-cluster', ...POINTER_OWNERS], [id]), { x: 0, y: 0 })).toBe(true);
  });

  it('asks only about layers the style has', () => {
    expect(onDot(fakeMap(['pins'], []), { x: 0, y: 0 })).toBe(false);
  });
});
