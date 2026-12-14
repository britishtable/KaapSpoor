import { describe, expect, it } from 'vitest';
import { DETAIL_LEAD, SOONER_LAYERS, applyDetail, minzoomsOf, readStoredDetail } from './detail';
import { buildStyle, POI_KINDS } from './style';
import { REGIONS } from './region';

/** A map stand-in that records zoom ranges the way MapLibre keeps them. */
function fakeMap(layers: { id: string; minzoom?: number; maxzoom?: number }[]) {
  const byId = new Map(layers.map((l) => [l.id, { ...l }]));
  return {
    getLayer: (id: string) => byId.get(id),
    setLayerZoomRange: (id: string, min: number, max: number) => Object.assign(byId.get(id)!, { minzoom: min, maxzoom: max }),
    byId
  };
}

describe('show details sooner', () => {
  it('brings details in two zoom levels earlier', () => {
    expect(DETAIL_LEAD).toBe(2);
  });

  it('names only layers that exist in every region style, and covers landmarks, trails and peaks', () => {
    for (const region of REGIONS) {
      const ids = new Set(buildStyle('selfhosted', '', region).layers.map((l) => l.id));
      for (const id of SOONER_LAYERS) expect(ids.has(id), `${region.id}: ${id}`).toBe(true);
    }
    for (const [kind] of POI_KINDS) {
      expect(SOONER_LAYERS).toContain(`pois-${kind}-dot`);
      expect(SOONER_LAYERS).toContain(`pois-${kind}`);
    }
    expect(SOONER_LAYERS).toEqual(expect.arrayContaining(['paths', 'paths-named', 'peaks-major', 'peaks-minor', 'peaks-dot']));
    // The headline peaks already show from z8; contours and shading are not "details".
    expect(SOONER_LAYERS).not.toContain('peaks-headline');
    expect(SOONER_LAYERS).not.toContain('contours-index');
  });

  it('lowers each layer from its own starting zoom, and puts it back', () => {
    const map = fakeMap([{ id: 'paths', minzoom: 12 }, { id: 'pois-hut-dot', minzoom: 10 }, { id: 'contours-index', minzoom: 10 }]);
    const base = minzoomsOf(map);
    applyDetail(map, base, 'sooner');
    expect(map.byId.get('paths')!.minzoom).toBe(10);
    expect(map.byId.get('pois-hut-dot')!.minzoom).toBe(8);
    expect(map.byId.get('contours-index')!.minzoom).toBe(10);
    // Applying twice does not keep lowering: it works from the style's own values.
    applyDetail(map, base, 'sooner');
    expect(map.byId.get('paths')!.minzoom).toBe(10);
    applyDetail(map, base, 'standard');
    expect(map.byId.get('paths')!.minzoom).toBe(12);
    expect(map.byId.get('pois-hut-dot')!.minzoom).toBe(10);
  });

  it('keeps a layer with no minzoom, and its maxzoom, as they are', () => {
    const map = fakeMap([{ id: 'peaks-dot', maxzoom: 18 }]);
    applyDetail(map, minzoomsOf(map), 'sooner');
    expect(map.byId.get('peaks-dot')).toEqual({ id: 'peaks-dot', maxzoom: 18 });
  });

  it('remembers the choice, and starts on standard', () => {
    expect(readStoredDetail(null)).toBe('standard');
    expect(readStoredDetail('sooner')).toBe('sooner');
    expect(readStoredDetail('nonsense')).toBe('standard');
  });
});
