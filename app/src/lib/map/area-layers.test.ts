import { describe, expect, it } from 'vitest';
import { NEAR_TARGETS, onDot, oncePerTap, ownersAt, POINTER_OWNERS, TAP_ORDER, tapTaker, wireAreaEvents } from './area-layers';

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

  it('is an Explore place drawn under the finger before the day line and pins, and a hike mark before the place', () => {
    expect(tapTaker(['explore-place', 'hike-day-line', 'pins'])).toBe('explore-place');
    expect(tapTaker(['explore-place', 'hike-night'])).toBe('hike-night');
    expect(tapTaker(['trip-waypoint', 'hike-night'])).toBe('trip-waypoint');
  });

  it('is the pin or cluster drawn over a base-map peak, place or POI label, not the label under it', () => {
    expect(tapTaker(['landmark', 'pins'])).toBe('pins');
    expect(tapTaker(['landmark', 'pins-cluster'])).toBe('pins-cluster');
    expect(tapTaker(['landmark', 'hike-day-line'])).toBe('hike-day-line');
    expect(tapTaker(['landmark', 'explore-place'])).toBe('explore-place');
  });

  it("is a base-map landmark before a listed hike's whole line under it", () => {
    expect(tapTaker(['hike-all-line', 'landmark'])).toBe('landmark');
  });

  it('is an Explore place near the tap before a base-map landmark near it', () => {
    expect(tapTaker([], ['landmark', 'explore-place'])).toBe('explore-place');
  });

  it('follows the draw order: Explore place, day line, pin, cluster, base-map landmark, whole hike line', () => {
    const at = (id: string) => TAP_ORDER.indexOf(id);
    const order = ['explore-place', 'hike-day-line', 'pins', 'pins-cluster', 'landmark', 'hike-all-line'];
    for (const id of order) expect(at(id), id).toBeGreaterThanOrEqual(0);
    expect(order.map(at)).toEqual([...order.map(at)].sort((a, b) => a - b));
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

describe('one decision per tap', () => {
  it('is reached once however many handlers ask about the same tap', () => {
    let asked = 0;
    const decide = oncePerTap((p: { x: number; y: number }) => {
      asked++;
      return p.x > 0 ? 'pins' : null;
    });
    const tap = { point: { x: 5, y: 5 }, originalEvent: {} };
    // A layer-scoped handler gets its own event object, round the same DOM event.
    for (let i = 0; i < 25; i++) expect(decide({ point: { ...tap.point }, originalEvent: tap.originalEvent })).toBe('pins');
    expect(asked).toBe(1);
    expect(decide({ point: { x: -1, y: 0 }, originalEvent: {} })).toBeNull();
    expect(asked).toBe(2);
  });

  it('is asked afresh for a call with no DOM event behind it', () => {
    let asked = 0;
    const decide = oncePerTap(() => ++asked);
    decide({ point: { x: 0, y: 0 } });
    decide({ point: { x: 0, y: 0 } });
    expect(asked).toBe(2);
  });
});

/** A map that records its handlers, and fires a click on a layer with that layer's features. */
function wiredMap(layers: string[], hit: string[]) {
  const handlers: { type: string; layer?: string; fn: (e: unknown) => void }[] = [];
  const map = {
    getLayer: (id: string) => (layers.includes(id) ? {} : undefined),
    queryRenderedFeatures: (_p: unknown, o: { layers: string[] }) => o.layers.filter((id) => hit.includes(id)).map((id) => ({ layer: { id } })),
    on: (type: string, a: unknown, b?: unknown) =>
      typeof a === 'function' ? handlers.push({ type, fn: a as never }) : handlers.push({ type, layer: a as string, fn: b as never }),
    getCanvas: () => ({ style: {} }),
    getZoom: () => 14
  };
  const click = (layer: string, properties: Record<string, unknown>) => {
    const e = { point: { x: 1, y: 1 }, lngLat: { lng: 18.4, lat: -33.9 }, originalEvent: {}, features: [{ properties }] };
    for (const h of handlers) if (h.type === 'click' && h.layer === layer) h.fn(e);
  };
  return { map: map as never, click };
}

const callbacks = (yields: boolean) => {
  const got = { trail: [] as string[], area: [] as string[] };
  const cb = {
    onAreaMove: () => {}, onAreaLeave: () => {}, onTrailMove: () => {}, onTrailLeave: () => {},
    onAreaClick: (id: string) => got.area.push(id),
    onTrailClick: (id: string) => got.trail.push(id),
    onBlankClick: () => {}, onZoom: () => {}, washMaxZoom: () => 12,
    yields: () => yields
  };
  return { cb, got };
};

describe('a trail or wash tapped where something else answers', () => {
  const layers = ['area-fill', 'area-trails', 'area-trails-approx', 'area-trails-faint', 'area-trails-faint-approx'];

  it('a trail tapped on a landmark (or anything else that takes the tap) is not selected as well', () => {
    const { map, click } = wiredMap(layers, ['area-trails']);
    const { cb, got } = callbacks(true);
    wireAreaEvents(map, cb);
    click('area-trails', { routeId: 'r1' });
    expect(got.trail).toEqual([]);
  });

  it('a plain trail tap still selects the trail', () => {
    const { map, click } = wiredMap(layers, ['area-trails']);
    const { cb, got } = callbacks(false);
    wireAreaEvents(map, cb);
    click('area-trails', { routeId: 'r1' });
    expect(got.trail).toEqual(['r1']);
  });

  it('a wash tapped on a landmark is not entered as well', () => {
    const { map, click } = wiredMap(layers, ['area-fill']);
    const { cb, got } = callbacks(true);
    wireAreaEvents(map, cb);
    click('area-fill', { areaId: 'a1' });
    expect(got.area).toEqual([]);
  });

  it('a plain wash tap still enters the area, and a trail over the wash still keeps it out', () => {
    const plain = wiredMap(layers, ['area-fill']);
    const a = callbacks(false);
    wireAreaEvents(plain.map, a.cb);
    plain.click('area-fill', { areaId: 'a1' });
    expect(a.got.area).toEqual(['a1']);

    const onTrail = wiredMap(layers, ['area-fill', 'area-trails']);
    const b = callbacks(false);
    wireAreaEvents(onTrail.map, b.cb);
    onTrail.click('area-fill', { areaId: 'a1' });
    expect(b.got.area).toEqual([]);
  });
});
