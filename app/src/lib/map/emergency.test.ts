import { describe, expect, it } from 'vitest';
import { toDMS, nearest, smsHref, RESCUE } from './emergency';

describe('toDMS', () => {
  it('writes a position as degrees, minutes and seconds with hemispheres', () => {
    expect(toDMS(-33.49599, 19.38486)).toBe('33°29\'45.6"S 19°23\'05.5"E');
  });
});

describe('nearest', () => {
  const places = [
    { name: 'Perry Refuge', lon: 19.38486, lat: -33.49599 },
    { name: 'Hoare Hut', lon: 19.32052, lat: -33.48213 }
  ];
  it('finds the closest place with its distance and bearing', () => {
    const n = nearest(places, { lon: 19.39, lat: -33.49 })!;
    expect(n.name).toBe('Perry Refuge');
    expect(n.distance).toMatch(/^8[12]\d m$/);
    expect(n.bearing).toMatch(/° S/);
  });
  it('is null with nothing to choose from', () => {
    expect(nearest([], { lon: 0, lat: 0 })).toBeNull();
  });
});

describe('smsHref', () => {
  it('opens the messaging app with the position, its accuracy and time, the nearest shelter and a map link', () => {
    const href = smsHref({ lon: 19.38486, lat: -33.49599, accuracy: 8, at: Date.UTC(2026, 11, 10, 12, 5) }, 'Perry Refuge (0 m)');
    expect(href.startsWith('sms:?body=')).toBe(true);
    const body = decodeURIComponent(href.slice('sms:?body='.length));
    expect(body).toContain('-33.49599, 19.38486');
    expect(body).toContain('±8 m');
    expect(body).toContain('Near Perry Refuge');
    expect(body).toContain('https://maps.google.com/?q=-33.49599,19.38486');
  });
});

describe('RESCUE', () => {
  it('lists the Western Cape wilderness rescue line and 112', () => {
    expect(RESCUE.map((r) => r.number)).toEqual(['021 937 0300', '112']);
  });
});
