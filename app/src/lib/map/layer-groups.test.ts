import { describe, expect, it, vi } from 'vitest';
import { LAYER_GROUPS, GROUP_LABELS, GROUP_INFO, applyVisibility, readStoredVisibility, ALL_ON, DEFAULT_VISIBILITY, VISIBILITY_VERSION, type GroupId } from './layer-groups';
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
      waterfalls: 'icon:waterfall', caves: 'icon:cave', camps: 'icon:camp', gates: 'icon:gate',
      trailheads: 'icon:trailhead', toilets: 'icon:toilets', beacons: 'icon:beacon', history: 'icon:history',
      picnic: 'icon:picnic', food: 'icon:food', info: 'icon:info', shelters: 'icon:shelter'
    };
    for (const [g, sw] of Object.entries(icons)) expect(GROUP_INFO[g as GroupId].swatch).toBe(sw);
  });

  it('explains every group and sorts it into a section', () => {
    for (const g of Object.keys(LAYER_GROUPS) as GroupId[]) {
      expect(GROUP_INFO[g].help.length, g).toBeGreaterThan(10);
      expect(['Landmarks', 'More landmarks', 'Lines', 'Ground'], g).toContain(GROUP_INFO[g].section);
    }
  });

  it.each([
    ['trailheads', 'trailhead'], ['toilets', 'toilets'], ['beacons', 'beacon'], ['history', 'history'],
    ['picnic', 'picnic'], ['food', 'food'], ['info', 'info'], ['shelters', 'shelter']
  ])('gives %s its own toggle over the %s layers', (g, kind) => {
    expect(LAYER_GROUPS[g as GroupId]).toEqual([`pois-${kind}-dot`, `pois-${kind}`]);
  });

  it('puts the extras that start off under More landmarks, and the essentials under Landmarks', () => {
    for (const g of ['picnic', 'food', 'info', 'shelters', 'gates'] as GroupId[]) expect(GROUP_INFO[g].section, g).toBe('More landmarks');
    for (const g of ['huts', 'water', 'trailheads', 'toilets', 'beacons', 'peaks', 'history'] as GroupId[]) expect(GROUP_INFO[g].section, g).toBe('Landmarks');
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
  it('starts with the essentials on and the extras off', () => {
    const off = ['picnic', 'food', 'info', 'shelters', 'gates'];
    for (const [g, on] of Object.entries(DEFAULT_VISIBILITY)) expect(on, g).toBe(!off.includes(g));
    expect(readStoredVisibility(null)).toEqual(DEFAULT_VISIBILITY);
  });
  it('keeps what was stored and fills in groups added since', () => {
    expect(readStoredVisibility(`{"v":${VISIBILITY_VERSION},"peaks":false}`)).toEqual({ ...DEFAULT_VISIBILITY, peaks: false });
  });
  it('turns the extras off once for settings saved before they started off, keeping every other choice', () => {
    const got = readStoredVisibility('{"gates":true,"huts":false,"contours":false}');
    expect(got.gates).toBe(false);
    expect(got.picnic).toBe(false);
    expect(got.history).toBe(true);
    expect(got.huts).toBe(false);
    expect(got.contours).toBe(false);
  });
  it('turns history on once for settings saved while it started off, keeping every other choice', () => {
    const got = readStoredVisibility('{"v":2,"history":false,"gates":true,"huts":false}');
    expect(got.history).toBe(true);
    expect(got.gates).toBe(true);
    expect(got.huts).toBe(false);
  });
  it('keeps history off for someone who turned it off after that', () => {
    expect(readStoredVisibility(`{"v":${VISIBILITY_VERSION},"history":false}`).history).toBe(false);
  });
  it('keeps the extras a user turned on after that', () => {
    expect(readStoredVisibility(`{"v":${VISIBILITY_VERSION},"gates":true,"history":true}`)).toMatchObject({ gates: true, history: true });
  });
  it('survives garbage', () => {
    expect(readStoredVisibility('{nope')).toEqual(DEFAULT_VISIBILITY);
  });
});
