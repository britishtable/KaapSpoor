import { describe, expect, it } from 'vitest';
import { NEAR_TARGETS, onDot, ownersAt, POINTER_OWNERS, TAP_ORDER, tapTaker } from './area-layers';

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

describe('which one thing answers a tap', () => {
  it("is an open hike's mark over its day line, over a pin, over a listed hike's line", () => {
    expect(tapTaker(['pins', 'hike-night'])).toBe('hike-night');
    expect(tapTaker(['hike-waypoint', 'pins'])).toBe('hike-waypoint');
    expect(tapTaker(['pins', 'hike-warning', 'hike-day-line'])).toBe('hike-warning');
    expect(tapTaker(['pins', 'hike-day-line'])).toBe('hike-day-line');
    expect(tapTaker(['hike-all-line', 'pins'])).toBe('pins');
    expect(tapTaker(['hike-all-line'])).toBe('hike-all-line');
  });

  it('is the mark drawn on top where two marks overlap: a night over a warning over a waypoint', () => {
    expect(tapTaker(['hike-waypoint', 'hike-warning', 'hike-night'])).toBe('hike-night');
    expect(tapTaker(['hike-waypoint', 'hike-warning'])).toBe('hike-warning');
  });

  it('is the pin under the finger, not a mark or landmark only beside it: no dead zone, no second answer', () => {
    // Beside the Perry Refuge night: the pin under the finger, the hut's label in its 10 px box.
    expect(tapTaker(['pins'], ['landmark'])).toBe('pins');
    expect(tapTaker(['hike-day-line'], ['landmark', 'trip-waypoint'])).toBe('hike-day-line');
  });

  it('is a landmark or trip waypoint near the tap only where nothing else is under the finger', () => {
    expect(tapTaker([], ['landmark'])).toBe('landmark');
    expect(tapTaker([], ['landmark', 'trip-waypoint'])).toBe('trip-waypoint');
  });

  it('is a landmark drawn under the finger before the day line and pins, and a hike mark before the landmark', () => {
    expect(tapTaker(['landmark', 'hike-day-line', 'pins'])).toBe('landmark');
    expect(tapTaker(['landmark', 'hike-night'])).toBe('hike-night');
    expect(tapTaker(['trip-waypoint', 'hike-night'])).toBe('trip-waypoint');
  });

  it('is nobody on nothing: a blank click', () => {
    expect(tapTaker([])).toBeNull();
    expect(tapTaker(['area-trails', 'paths'])).toBeNull();
  });

  it('ranks every pointer owner and near target, and nothing else', () => {
    expect([...TAP_ORDER].sort()).toEqual([...POINTER_OWNERS, ...NEAR_TARGETS].sort());
  });
});

describe('what is drawn under the finger', () => {
  it('is asked of the tap point itself, never a box round it', () => {
    // A pin under the finger and a night mark a few pixels off: the mark's layer is not hit at the
    // point (its own click never fires), so it is not under the finger. A box would find it, and the
    // pin would yield to a mark that never answers.
    const asked: unknown[] = [];
    const map = {
      getLayer: () => ({}),
      queryRenderedFeatures: (p: unknown, o: { layers: string[] }) => {
        asked.push(p);
        const isPoint = Array.isArray(p) && typeof p[0] === 'number';
        const hit = isPoint ? ['pins'] : ['pins', 'hike-night'];
        return o.layers.filter((id) => hit.includes(id)).map((id) => ({ layer: { id } }));
      }
    } as never;
    expect(ownersAt(map, { x: 100, y: 200 })).toEqual(['pins']);
    expect(asked).toEqual([[100, 200]]);
  });

  it('asks only about layers the style has', () => {
    expect(ownersAt(fakeMap(['pins'], ['pins']), { x: 0, y: 0 })).toEqual(['pins']);
    expect(ownersAt(fakeMap([], []), { x: 0, y: 0 })).toEqual([]);
  });
});
