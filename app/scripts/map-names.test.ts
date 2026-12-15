import { describe, expect, it } from 'vitest';
import { collectNames, type RawName } from './map-names';

const bbox = { west: 18, south: -35, east: 20, north: -33 };
const point = (layer: string, props: Record<string, unknown>, at: [number, number]): RawName => ({ layer, props, type: 'Point', coords: [at] });
const line = (layer: string, props: Record<string, unknown>, coords: [number, number][]): RawName => ({ layer, props, type: 'LineString', coords });

describe('collectNames', () => {
  it('takes a peak with its height', () => {
    expect(collectNames([point('peaks', { name: "Devil's Peak", ele: '1000' }, [18.43912345, -33.95412345])], bbox)).toEqual([
      { name: "Devil's Peak", kind: 'peak', lon: 18.43912, lat: -33.95412, ele: 1000 }
    ]);
  });

  it('leaves a height out when the map has none', () => {
    const [got] = collectNames([point('peaks', { name: 'Tierkop' }, [19.3, -33.5])], bbox);
    expect(got).toEqual({ name: 'Tierkop', kind: 'peak', lon: 19.3, lat: -33.5 });
  });

  it('counts a peak once though two tiles hold it', () => {
    const got = collectNames([
      point('peaks', { name: 'Tierkop', ele: 1500 }, [19.3, -33.5]),
      point('peaks', { name: 'Tierkop', ele: 1500 }, [19.30001, -33.50001])
    ], bbox);
    expect(got).toHaveLength(1);
  });

  it('keeps two peaks of one name that stand apart', () => {
    const got = collectNames([
      point('peaks', { name: 'Tafelberg' }, [19.3, -33.5]),
      point('peaks', { name: 'Tafelberg' }, [19.6, -33.2])
    ], bbox);
    expect(got).toHaveLength(2);
  });

  it('joins the pieces of one kloof the tiles cut it into, and puts it on the kloof', () => {
    const got = collectNames([
      line('terrain_names', { name: 'Disa Gorge', natural: 'gorge' }, [[18.400, -33.98], [18.405, -33.98]]),
      line('terrain_names', { name: 'Disa Gorge', natural: 'gorge' }, [[18.405, -33.98], [18.410, -33.98], [18.415, -33.98]])
    ], bbox);
    expect(got).toEqual([{ name: 'Disa Gorge', kind: 'kloof', lon: 18.405, lat: -33.98 }]);
  });

  it('calls valleys and gorges kloofs, and ridges ridges', () => {
    const kinds = (natural: string) => collectNames([line('terrain_names', { name: 'X', natural }, [[19, -34], [19.001, -34]])], bbox)[0].kind;
    expect(kinds('valley')).toBe('kloof');
    expect(kinds('gorge')).toBe('kloof');
    expect(kinds('ridge')).toBe('ridge');
    expect(kinds('arete')).toBe('ridge');
  });

  it('reads a stream named as a kloof or ravine as the kloof, and other water as what it is', () => {
    const kind = (name: string, waterway: string) => collectNames([line('waterways', { name, waterway }, [[19, -34], [19.001, -34]])], bbox)[0].kind;
    expect(kind('Oudekraalkloof', 'stream')).toBe('kloof');
    expect(kind('Needle Ravine', 'stream')).toBe('kloof');
    expect(kind('Platpoortstroom', 'stream')).toBe('stream');
    expect(kind('Klein Bergrivier', 'river')).toBe('river');
  });

  it('is one kloof when the map names it as terrain and as water', () => {
    const got = collectNames([
      line('terrain_names', { name: 'Boskloof', natural: 'valley' }, [[19.3, -33.5], [19.31, -33.5]]),
      line('waterways', { name: 'Boskloof', waterway: 'stream' }, [[19.301, -33.5], [19.309, -33.5]])
    ], bbox);
    expect(got).toHaveLength(1);
    expect(got[0].kind).toBe('kloof');
  });

  it('is a pass, not a peak, when the map holds a nek as both', () => {
    const got = collectNames([
      point('peaks', { name: 'Constantianek', ele: 212 }, [18.40492, -34.0118]),
      point('pois', { name: 'Constantianek', kind: 'pass' }, [18.40492, -34.0118]),
      point('peaks', { name: 'Vlakkenberg', ele: 568 }, [18.39, -34.02])
    ], bbox);
    expect(got).toEqual([
      { name: 'Constantianek', kind: 'pass', lon: 18.40492, lat: -34.0118, ele: 212 },
      { name: 'Vlakkenberg', kind: 'peak', lon: 18.39, lat: -34.02, ele: 568 }
    ]);
  });

  it('takes crags', () => {
    expect(collectNames([line('cliffs', { name: 'Hellfire Crags' }, [[19.3, -33.5], [19.301, -33.5]])], bbox)[0]).toMatchObject({ name: 'Hellfire Crags', kind: 'cliff' });
  });

  it('takes the landmarks a walker looks for, and leaves cafes, beacons and boards', () => {
    const got = collectNames([
      point('pois', { name: 'Shortys cave', kind: 'cave' }, [18.4, -34]),
      point('pois', { name: 'Elephant Eye', kind: 'viewpoint', ele: 450 }, [18.41, -34]),
      point('pois', { name: 'Harbour Cafe', kind: 'food' }, [18.42, -34]),
      point('pois', { name: 'LS1', kind: 'beacon' }, [18.43, -34]),
      point('pois', { name: 'Reserve map', kind: 'info' }, [18.44, -34])
    ], bbox);
    expect(got.map((n) => [n.name, n.kind])).toEqual([['Elephant Eye', 'viewpoint'], ['Shortys cave', 'cave']]);
    expect(got[0].ele).toBe(450);
  });

  it('leaves out what has no name, roads, paths and towns', () => {
    expect(collectNames([
      point('peaks', {}, [19.3, -33.5]),
      point('peaks', { name: '  ' }, [19.3, -33.5]),
      line('roads', { name: 'Kloof Road' }, [[18.4, -34], [18.41, -34]]),
      line('paths', { name: 'Pipe Track' }, [[18.4, -34], [18.41, -34]]),
      point('places', { name: 'Hout Bay' }, [18.35, -34.04])
    ], bbox)).toEqual([]);
  });

  it('leaves out a name outside the region the map opens on', () => {
    expect(collectNames([point('peaks', { name: 'Far Peak' }, [21, -33.5])], bbox)).toEqual([]);
  });

  it('lists names in the order of the alphabet, so a rebuild changes only what changed', () => {
    const got = collectNames([point('peaks', { name: 'Zebra Kop' }, [19.3, -33.5]), point('peaks', { name: 'Aasvoelkop' }, [19.4, -33.5])], bbox);
    expect(got.map((n) => n.name)).toEqual(['Aasvoelkop', 'Zebra Kop']);
  });
});
