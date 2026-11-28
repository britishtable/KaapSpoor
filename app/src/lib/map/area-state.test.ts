import { describe, it, expect } from 'vitest';
import { get } from 'svelte/store';
import { areaState, enterArea, hoverArea, showCard, areaFromUrl, areaHref } from './area-state';

describe('areaFromUrl', () => {
  const known = new Set(['table-mountain', 'cape-peninsula']);
  it('ignores an unknown id', () => {
    expect(areaFromUrl(new URL('https://x/?area=nonsense'), known)).toBeNull();
  });
  it('returns a known id', () => {
    expect(areaFromUrl(new URL('https://x/?area=table-mountain'), known)).toBe('table-mountain');
  });
  it('is null when absent', () => {
    expect(areaFromUrl(new URL('https://x/'), known)).toBeNull();
  });
});

describe('areaHref', () => {
  it('links to the root for no area', () => {
    expect(areaHref('/KaapSpoor', null)).toBe('/KaapSpoor/');
    expect(areaHref('', null)).toBe('/');
  });
  it('carries an encoded id', () => {
    expect(areaHref('/KaapSpoor', 'table-mountain--x')).toBe('/KaapSpoor/?area=table-mountain--x');
    expect(areaHref('', 'a b')).toBe('/?area=a%20b');
  });
});

describe('area state', () => {
  it('enterArea clears the card and the hover', () => {
    hoverArea('a');
    showCard('b');
    enterArea('c');
    expect(get(areaState)).toEqual({ areaId: 'c', hoveredAreaId: null, cardAreaId: null });
  });
  it('hover and card set independently', () => {
    enterArea(null);
    hoverArea('a');
    showCard('b');
    expect(get(areaState)).toEqual({ areaId: null, hoveredAreaId: 'a', cardAreaId: 'b' });
  });
});
