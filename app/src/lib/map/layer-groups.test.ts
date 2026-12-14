import { describe, expect, it, vi } from 'vitest';
import { LAYER_GROUPS, GROUP_LABELS, GROUP_INFO, applyVisibility, readStoredVisibility, ALL_ON, type GroupId } from './layer-groups';
import { buildStyle } from './style';
import { REGIONS } from './region';

describe('LAYER_GROUPS', () => {
  it.each(REGIONS.map((r) => [r.id, r] as const))('names only layers that exist in the %s style', (_, region) => {
    const ids = new Set(buildStyle('selfhosted', '', region).layers.map((l) => l.id));
    for (const [group, layers] of Object.entries(LAYER_GROUPS)) {
      expect(layers.length, group).toBeGreaterThan(0);
      for (const id of layers) expect(ids.has(id), `${group}: ${id}`).toBe(true);
    }
  });

  it('puts the route network in its own group', () => {
    expect(LAYER_GROUPS.network).toEqual(['network-line', 'network-approx', 'network-label']);
  });

  it('has a toggle for my trip', () => {
    expect(LAYER_GROUPS.trip).toEqual(['trip-line', 'trip-badge', 'trip-label']);
  });

  it('has a toggle for named places', () => {
    expect(LAYER_GROUPS.places).toEqual(['landmark-places']);
  });

  it('has toggles for cliffs and for kloof and ridge names', () => {
    expect(LAYER_GROUPS.cliffs).toEqual(['cliffs', 'cliffs-teeth']);
    expect(LAYER_GROUPS.terrainNames).toEqual(['terrain-names', 'terrain-names-point']);
    expect(LAYER_GROUPS.peaks).toContain('peaks-dot');
    expect(LAYER_GROUPS.peaks).toContain('peaks-dot-small');
  });

  it('shows each landmark kind in the legend by its icon', () => {
    const icons: Partial<Record<GroupId, string>> = {
      peaks: 'icon:peak', huts: 'icon:hut', passes: 'icon:pass', viewpoints: 'icon:viewpoint', water: 'icon:water',
      waterfalls: 'icon:waterfall', caves: 'icon:cave', camps: 'icon:camp', gates: 'icon:gate'
    };
    for (const [g, sw] of Object.entries(icons)) expect(GROUP_INFO[g as GroupId].swatch).toBe(sw);
  });

  it('explains every group and sorts it into a section', () => {
    for (const g of Object.keys(LAYER_GROUPS) as GroupId[]) {
      expect(GROUP_INFO[g].help.length, g).toBeGreaterThan(10);
      expect(['Landmarks', 'Lines', 'Ground'], g).toContain(GROUP_INFO[g].section);
    }
  });

  it('has a rivers toggle', () => {
    expect(LAYER_GROUPS.rivers).toEqual(['waterways', 'waterways-label']);
  });

  it('labels every group', () => {
    for (const g of Object.keys(LAYER_GROUPS)) expect(GROUP_LABELS[g as GroupId]).toBeTruthy();
  });
});

describe('applyVisibility', () => {
  it('hides every layer of a group that is off and shows the rest', () => {
    const set = vi.fn();
    const map = { getLayer: () => ({}), setLayoutProperty: set };
    applyVisibility(map, { ...ALL_ON, peaks: false });
    for (const id of LAYER_GROUPS.peaks) expect(set).toHaveBeenCalledWith(id, 'visibility', 'none');
    for (const id of LAYER_GROUPS.huts) expect(set).toHaveBeenCalledWith(id, 'visibility', 'visible');
  });

  it('skips a layer the current style lacks', () => {
    const set = vi.fn();
    applyVisibility({ getLayer: () => undefined, setLayoutProperty: set }, ALL_ON);
    expect(set).not.toHaveBeenCalled();
  });
});

describe('readStoredVisibility', () => {
  it('starts with everything on', () => {
    expect(readStoredVisibility(null)).toEqual(ALL_ON);
  });
  it('keeps what was stored and fills in groups added since', () => {
    expect(readStoredVisibility('{"peaks":false}')).toEqual({ ...ALL_ON, peaks: false });
  });
  it('survives garbage', () => {
    expect(readStoredVisibility('{nope')).toEqual(ALL_ON);
  });
});
