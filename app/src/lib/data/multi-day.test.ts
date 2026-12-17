import { describe, expect, it } from 'vitest';
import { dayDistance, farFromLine, firstSentence, hikeLine, km, sleepWord, walkedLabel, type MultiDayDay, type MultiDaySummary } from './multi-day';

const summary = (over: Partial<MultiDaySummary> = {}): MultiDaySummary => ({
  hike: 'hex-traverse', days: 4, distanceM: 26064, ascentM: 2462, sleeps: 3, basis: 'walked', walked: '2026-12',
  publishedDistanceM: null, sleepKind: 'hut', ...over
});
const day = (over: Partial<MultiDayDay> = {}): MultiDayDay => ({
  day: 1, from: 'A', to: 'B', sleep: null, distanceM: 8040, ascentM: 1245, descentM: 121, basis: 'mapped', parts: [],
  published: null, ...over
});
const robertson = { title: 'Arangieskop Hiking Trail - Robertson Tourism', url: 'https://www.robertsonr62.com/x' };

describe('a multi-day hike in words', () => {
  it('reads a list row as days, distance and the nights', () => {
    expect(hikeLine(summary())).toBe('4 days · 26.1 km · 3 huts');
  });

  it('gives the published total, said as published, in place of the measured one', () => {
    expect(hikeLine(summary({ days: 2, distanceM: 17174, publishedDistanceM: 20900, sleeps: 1 }))).toBe('2 days · 20.9 km published · 1 hut');
  });

  it('names nights in places of more than one kind as nights', () => {
    expect(sleepWord('hut', 1)).toBe('1 hut');
    expect(sleepWord('camp', 2)).toBe('2 camps');
    expect(sleepWord('shelter', 2)).toBe('2 shelters');
    expect(sleepWord(null, 3)).toBe('3 nights');
    expect(sleepWord('hut', 0)).toBe('');
    expect(hikeLine(summary({ sleeps: 0, sleepKind: null, days: 1 }))).toBe('1 day · 26.1 km');
  });

  it('says a walked month in words, never the dates', () => {
    expect(walkedLabel('2026-12')).toBe('walked December 2026');
    expect(walkedLabel(null)).toBeNull();
    expect(walkedLabel('2026-13')).toBeNull();
  });

  it("gives a day's measured distance, or the published one with its source when there is one", () => {
    expect(dayDistance(day())).toEqual({ text: '8.0 km', published: null });
    expect(dayDistance(day({ published: { distanceM: 9500, source: robertson } }))).toEqual({ text: '9.5 km published', published: robertson });
  });

  it('rounds kilometres to one place', () => {
    expect(km(26064)).toBe('26.1 km');
    expect(km(11400)).toBe('11.4 km');
  });

  it('takes the first sentence of a write-up, whole', () => {
    expect(firstSentence('Thomas Hut is a stone hut. It sleeps 12.')).toBe('Thomas Hut is a stone hut.');
    expect(firstSentence('Built c. 1950 by the club. Locked.')).toBe('Built c. 1950 by the club.');
    expect(firstSentence('No full stop')).toBe('No full stop');
    expect(firstSentence('Built in 1971, at about 1,760 m. It sleeps 20.')).toBe('Built in 1971, at about 1,760 m.');
    expect(firstSentence('Near St. James. Open.')).toBe('Near St. James.');
  });

  it('says how far a waypoint lies from the line only when it is well off it', () => {
    expect(farFromLine(127)).toBeNull();
    expect(farFromLine(250)).toBe('250 m from the line');
    expect(farFromLine(1912)).toBe('1.9 km from the line');
  });
});
