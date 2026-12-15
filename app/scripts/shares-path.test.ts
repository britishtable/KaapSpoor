import { describe, expect, it } from 'vitest';
import { withSharedPaths } from './shares-path';

const route = (id: string, title: string) => ({ id, title }) as { id: string; title: string; sharesPath?: { id: string; title: string }[] };

describe('withSharedPaths', () => {
  it('links each route of a pair to the other, by title', () => {
    const a = route('a', 'Diagonal Route'), b = route('osm-1', 'Kasteelspoort loop'), c = route('c', 'Alone');
    withSharedPaths([a, b, c], [['a', 'osm-1']]);
    expect(a.sharesPath).toEqual([{ id: 'osm-1', title: 'Kasteelspoort loop' }]);
    expect(b.sharesPath).toEqual([{ id: 'a', title: 'Diagonal Route' }]);
    expect(c.sharesPath).toBeUndefined();
  });
  it('gathers several pairs on one route, in file order', () => {
    const loop = route('osm-2', 'Loop'), w = route('w', 'Wood Ravine'), k = route('k', 'Corridor Ravine');
    withSharedPaths([loop, w, k], [['osm-2', 'w'], ['osm-2', 'k']]);
    expect(loop.sharesPath!.map((x) => x.id)).toEqual(['w', 'k']);
  });
  it('refuses a pair naming a route that does not exist, so a renamed route is noticed', () => {
    expect(() => withSharedPaths([route('a', 'A')], [['a', 'gone']])).toThrow(/gone/);
  });
});
