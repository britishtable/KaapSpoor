import { describe, it, expect } from 'vitest';
import { entry } from '../components/area-fixtures.test-helpers';
import type { RouteIndexEntry } from './types';
import type { Landmark } from '$lib/map/landmarks';
import {
  FULL_RANGE,
  PURPOSES,
  homeHref,
  isScramble,
  purposeCount,
  purposeElsewhere,
  purposeFromUrl,
  purposeRows,
  stepUp,
  toggleGrade
} from './purposes';

function r(
  id: string,
  grade: string | null,
  source: RouteIndexEntry['source'] = 'mountain-meanders',
  title = id
): RouteIndexEntry {
  return entry(id, [], { grade, source, title });
}

describe('the address', () => {
  const at = (q: string) => purposeFromUrl(new URL(`https://x.test/${q}`));
  it('reads no purpose as Everything with the full range', () =>
    expect(at('')).toEqual({ id: null, grades: { lo: 1, hi: 5 } }));
  it('reads a purpose and its grades', () =>
    expect(at('?for=scrambles&grades=2-4')).toEqual({ id: 'scrambles', grades: { lo: 2, hi: 4 } }));
  it('reads a single grade', () =>
    expect(at('?for=scrambles&grades=3').grades).toEqual({ lo: 3, hi: 3 }));
  it.each(['?for=nonsense', '?for=', '?for=SCRAMBLES'])('%s is Everything', (q) => expect(at(q).id).toBeNull());
  it.each(['?for=scrambles', '?for=scrambles&grades=abc', '?for=scrambles&grades=9-1', '?for=scrambles&grades=0-3', '?for=scrambles&grades=4-2'])(
    '%s falls back to the full range', (q) => expect(at(q)).toEqual({ id: 'scrambles', grades: { lo: 1, hi: 5 } }));

  it('writes only what is not the default, area first', () => {
    const none = { id: null, grades: FULL_RANGE };
    expect(homeHref('', { area: null, purpose: none })).toBe('/');
    expect(homeHref('/KaapSpoor', { area: 'table-mountain--lions-head', purpose: none })).toBe('/KaapSpoor/?area=table-mountain--lions-head');
    expect(homeHref('', { area: null, purpose: { id: 'scrambles', grades: FULL_RANGE } })).toBe('/?for=scrambles');
    expect(homeHref('', { area: 'table-mountain--lions-head', purpose: { id: 'scrambles', grades: { lo: 2, hi: 4 } } }))
      .toBe('/?area=table-mountain--lions-head&for=scrambles&grades=2-4');
    expect(homeHref('', { area: null, purpose: { id: 'scrambles', grades: { lo: 3, hi: 3 } } })).toBe('/?for=scrambles&grades=3');
  });
  it('round-trips', () => {
    const p = { id: 'scrambles' as const, grades: { lo: 2, hi: 3 } };
    expect(purposeFromUrl(new URL('https://x.test' + homeHref('', { area: null, purpose: p })))).toEqual(p);
  });
});

describe('scrambles', () => {
  it('counts a ranged grade when the ranges overlap', () => {
    expect(isScramble(r('a', '3-4'), { lo: 4, hi: 4 })).toBe(true);
    expect(isScramble(r('a', '3-4'), { lo: 3, hi: 3 })).toBe(true);
    expect(isScramble(r('a', '3-4'), { lo: 1, hi: 2 })).toBe(false);
    expect(isScramble(r('a', '3-4'), { lo: 5, hi: 5 })).toBe(false);
  });
  it('never counts a route with no scramble grade, whatever OSM says of it', () => {
    const osm = { ...r('a', null, 'openstreetmap'), difficulty: 'Demanding alpine hiking (SAC T5)' };
    expect(isScramble(osm, FULL_RANGE)).toBe(false);
    expect(isScramble(r('a', 'B'), FULL_RANGE)).toBe(false);
  });
  it('lists easiest first, a range by its low end then its high end, then by title', () => {
    const rows = purposeRows(
      [r('d', '3'), r('c', '1/2', undefined, 'Zebra'), r('b', '1', undefined, 'Yak'), r('a', '1', undefined, 'Ant'), r('x', null)],
      { id: 'scrambles', grades: FULL_RANGE });
    expect(rows.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('with no purpose, returns the entries as they came', () => {
    const es = [r('b', '3'), r('a', null)];
    expect(purposeRows(es, { id: null, grades: FULL_RANGE })).toBe(es);
  });
  it('counts over the full range', () =>
    expect(purposeCount([r('a', '1'), r('b', null), r('c', '4/5')], 'scrambles')).toBe(2));
});

describe('toggleGrade', () => {
  it('a grade outside the range stretches it', () => {
    expect(toggleGrade({ lo: 2, hi: 3 }, 5)).toEqual({ lo: 2, hi: 5 });
    expect(toggleGrade({ lo: 3, hi: 4 }, 1)).toEqual({ lo: 1, hi: 4 });
  });
  it('an end grade pulls that end in', () => {
    expect(toggleGrade({ lo: 2, hi: 4 }, 2)).toEqual({ lo: 3, hi: 4 });
    expect(toggleGrade({ lo: 2, hi: 4 }, 4)).toEqual({ lo: 2, hi: 3 });
  });
  it('a grade inside the range becomes the whole range', () =>
    expect(toggleGrade({ lo: 1, hi: 5 }, 3)).toEqual({ lo: 3, hi: 3 }));
  it('the only grade left cannot be turned off', () =>
    expect(toggleGrade({ lo: 3, hi: 3 }, 3)).toEqual({ lo: 3, hi: 3 }));
  it.each([0, 6, -1, 2.5, NaN])('ignores %s, which is no grade', (g) =>
    expect(toggleGrade({ lo: 2, hi: 3 }, g)).toEqual({ lo: 2, hi: 3 }));
});

describe('purposeElsewhere', () => {
  const region = (id: string, entries: RouteIndexEntry[]) => ({ id, label: id.toUpperCase(), entries });
  it('offers nothing when no other region has a match', () =>
    expect(purposeElsewhere([region('here', []), region('there', [r('a', null)])], 'here')).toEqual({}));
  it('offers the one other region with matches, and how many', () =>
    expect(purposeElsewhere([region('here', []), region('there', [r('a', '2'), r('b', '3'), r('c', null)])], 'here'))
      .toEqual({ scrambles: { regionId: 'there', regionName: 'THERE', count: 2 } }));
  it('never offers the open region, even with the most', () =>
    expect(purposeElsewhere([region('here', [r('a', '1'), r('b', '2'), r('c', '3')]), region('there', [r('d', '4')])], 'here'))
      .toEqual({ scrambles: { regionId: 'there', regionName: 'THERE', count: 1 } }));
  it('of several, offers the one with the most', () =>
    expect(purposeElsewhere([region('here', []), region('a', [r('x', '1')]), region('b', [r('y', '1'), r('z', '2')])], 'here').scrambles?.regionId)
      .toBe('b'));
});

describe('stepUp', () => {
  it('is one grade above the hardest route done', () =>
    expect(stepUp([r('a', '2'), r('b', '3-4'), r('c', null)])).toEqual({ lo: 5, hi: 5 }));
  it('is nothing with nothing graded done, or when the hardest is already 5', () => {
    expect(stepUp([])).toBeNull();
    expect(stepUp([r('a', null)])).toBeNull();
    expect(stepUp([r('a', '5')])).toBeNull();
  });
});

describe('explore', () => {
  const lm = (name: string, kind: string): Landmark => ({ name, kind, lon: 0, lat: 0, text: 'x', sources: [] });
  const at = (q: string) => purposeFromUrl(new URL(`https://x.test/${q}`));

  it('is a purpose in the address, with no kinds hidden by default', () =>
    expect(at('?for=explore')).toEqual({ id: 'explore', grades: FULL_RANGE, hidden: [] }));
  it('reads the kinds turned off, sorted and once each', () =>
    expect(at('?for=explore&hide=peak,cave,peak').hidden).toEqual(['cave', 'peak']));
  it.each(['?for=explore&hide=', '?for=explore&hide=,,', '?for=explore&hide=PEAK;drop%20table', '?for=explore&hide=1,2'])(
    '%s hides nothing it cannot name', (q) => expect(at(q).hidden).toEqual([]));
  it('ignores grades under Explore and a hide under Scrambles', () => {
    expect(at('?for=explore&grades=2-3').grades).toEqual(FULL_RANGE);
    expect(at('?for=scrambles&hide=cave')).toEqual({ id: 'scrambles', grades: FULL_RANGE });
  });
  it('writes the kinds hidden after the purpose, and nothing when none are', () => {
    expect(homeHref('', { area: null, purpose: { id: 'explore', grades: FULL_RANGE, hidden: [] } })).toBe('/?for=explore');
    expect(homeHref('', { area: 'a', purpose: { id: 'explore', grades: FULL_RANGE, hidden: ['cave', 'peak'] } }))
      .toBe('/?area=a&for=explore&hide=cave%2Cpeak');
  });
  it('round-trips', () => {
    const p = { id: 'explore' as const, grades: FULL_RANGE, hidden: ['history'] };
    expect(purposeFromUrl(new URL('https://x.test' + homeHref('', { area: null, purpose: p })))).toEqual(p);
  });
  it('lists no routes, so the map pins none', () =>
    expect(purposeRows([r('a', '2'), r('b', null)], { id: 'explore', grades: FULL_RANGE })).toEqual([]));
  it('counts the write-ups, and only them', () => {
    expect(purposeCount([r('a', '2')], 'explore', [lm('A', 'cave'), lm('B', 'hut')])).toBe(2);
    expect(purposeCount([r('a', '2')], 'explore')).toBe(0);
    expect(purposeCount([r('a', '2')], 'scrambles', [lm('A', 'cave')])).toBe(1);
  });
  it('lists the places of the kinds not hidden', () => {
    const def = PURPOSES.find((p) => p.id === 'explore')!;
    const list = [lm('A', 'cave'), lm('B', 'hut'), lm('C', 'cave')];
    expect(def.places(list, { id: 'explore', grades: FULL_RANGE, hidden: ['cave'] }).map((p) => p.name)).toEqual(['B']);
    expect(def.places(list, { id: 'explore', grades: FULL_RANGE }).map((p) => p.name)).toEqual(['A', 'B', 'C']);
  });
  it('offers the region with the most write-ups when the open one has none', () => {
    const region = (id: string, places: Landmark[]) => ({ id, label: id.toUpperCase(), entries: [], places });
    expect(purposeElsewhere([region('here', []), region('a', [lm('x', 'cave')]), region('b', [lm('y', 'hut'), lm('z', 'cave')])], 'here'))
      .toEqual({ explore: { regionId: 'b', regionName: 'B', count: 2 } });
  });
  it('says what it has nothing of, and why', () => {
    const def = PURPOSES.find((p) => p.id === 'explore')!;
    expect(def.empty('Cape Town', { id: 'explore', grades: FULL_RANGE })).toBe('No places with a write-up in Cape Town.');
    expect(def.empty('Cape Town', { id: 'explore', grades: FULL_RANGE, hidden: ['cave'] })).toBe('No places of the kinds chosen in Cape Town.');
    const scr = PURPOSES.find((p) => p.id === 'scrambles')!;
    expect(scr.empty("Lion's Head", { id: 'scrambles', grades: FULL_RANGE })).toBe("No scrambles at this grade in Lion's Head.");
  });
});
