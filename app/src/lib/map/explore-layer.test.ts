import { describe, it, expect, vi } from 'vitest';
import { EXPLORE_LAYER, EXPLORE_SOURCE, QUIET_LAYERS, QUIET_OPACITY, exploreFeatures, exploreIcon, exploreLayer, quietLandmarks } from './explore-layer';
import { ICON_KINDS } from './landmark-icons';
import { LAYER_GROUPS } from './layer-groups';

describe('exploreIcon', () => {
  it("a kind with an icon wears its own; a saddle the pass's; any other the plain mark", () => {
    expect(exploreIcon('cave')).toBe('lm-cave');
    expect(exploreIcon('saddle')).toBe('lm-pass');
    expect(exploreIcon('kloof')).toBe('lm-mark');
    expect(ICON_KINDS.mark).toBeTruthy();
  });
});

describe('exploreFeatures', () => {
  it('is a point per place, with its name, kind, icon and list rank', () => {
    const fc = exploreFeatures([
      { name: 'Wolfberg Cracks', kind: 'kloof', lon: 19.2762, lat: -32.47215, text: 'x', sources: [] },
      { name: 'Fort', kind: 'history', lon: 1, lat: 2, text: 'x', sources: [] },
      { name: 'Odd', kind: 'spaceport', lon: 1, lat: 2, text: 'x', sources: [] }
    ]);
    expect(fc.features[0]).toEqual({
      type: 'Feature',
      properties: { name: 'Wolfberg Cracks', kind: 'kloof', icon: 'lm-mark', rank: 11 },
      geometry: { type: 'Point', coordinates: [19.2762, -32.47215] }
    });
    expect(fc.features[1].properties!.rank).toBe(0);
    expect(fc.features[2].properties!.rank).toBeGreaterThan(20);
  });
});

describe('exploreLayer', () => {
  it('draws from its own source, icons always, names from z11', () => {
    const l = exploreLayer();
    expect(l.id).toBe(EXPLORE_LAYER);
    expect(l.source).toBe(EXPLORE_SOURCE);
    expect(l.layout!['icon-allow-overlap']).toBe(true);
    expect(l.layout!['text-field']).toEqual(['step', ['zoom'], '', 11, ['get', 'name']]);
  });
});

describe('quietLandmarks', () => {
  it('fades every landmark and peak layer there is, the named places too, but never its own', () => {
    const ids = QUIET_LAYERS.map(([id]) => id);
    for (const g of ['peaks', 'huts', 'history', 'caves', 'water'] as const) for (const id of LAYER_GROUPS[g]) expect(ids).toContain(id);
    // A written-up place is drawn again in Explore's own layer: its base-map name would be a second copy.
    expect(QUIET_LAYERS).toContainEqual(['landmark-places', ['text-opacity'], 'place']);
    expect(ids).not.toContain(EXPLORE_LAYER);
  });

  it('sets the fade on, and back to full, only on layers the style has', () => {
    const set = vi.fn();
    const map = { getLayer: (id: string) => (id === 'pois-hut' || id === 'peaks-dot-small' ? {} : undefined), setPaintProperty: set };
    quietLandmarks(map, true);
    expect(set.mock.calls).toEqual([
      ['peaks-dot-small', 'circle-opacity', QUIET_OPACITY],
      ['peaks-dot-small', 'circle-stroke-opacity', QUIET_OPACITY],
      ['pois-hut', 'text-opacity', QUIET_OPACITY]
    ]);
    set.mockClear();
    quietLandmarks(map, false);
    expect(set.mock.calls.every(([, , v]) => v === 1)).toBe(true);
  });

  it('leaves the kinds a purpose keeps at full strength, and fades the rest', () => {
    const set = vi.fn();
    const has = new Set(['pois-hut', 'pois-hut-dot', 'pois-history', 'pois-picnic-dot', 'peaks-dot', 'pois-water']);
    const map = { getLayer: (id: string) => (has.has(id) ? {} : undefined), setPaintProperty: set };
    quietLandmarks(map, true, ['hut', 'water', 'peak']);
    const faded = set.mock.calls.filter(([, , v]) => v === QUIET_OPACITY).map(([id]) => id);
    const full = set.mock.calls.filter(([, , v]) => v === 1).map(([id]) => id);
    expect([...new Set(faded)].sort()).toEqual(['pois-history', 'pois-picnic-dot']);
    expect([...new Set(full)].sort()).toEqual(['peaks-dot', 'pois-hut', 'pois-hut-dot', 'pois-water']);
  });

  it('names the kind of every layer it fades', () => {
    expect(QUIET_LAYERS.find(([id]) => id === 'peaks-major')?.[2]).toBe('peak');
    expect(QUIET_LAYERS.find(([id]) => id === 'pois-hut-dot')?.[2]).toBe('hut');
  });
});
