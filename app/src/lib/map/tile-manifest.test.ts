import { describe, it, expect } from 'vitest';
import { parseManifest, tileFileUrl, TILE_HOST } from './tile-manifest';

const file = (name: string, bytes = 5) => ({ name, bytes, sha256: 'a'.repeat(64) });
const region = (id = 'hex-river', over: object = {}) => ({
  id,
  bytes: 20,
  version: '0123456789abcdef',
  files: ['trails', 'contours', 'hillshade', 'terrain'].map((n) => file(n)),
  ...over
});

describe('parseManifest', () => {
  it('accepts a well-formed manifest', () => {
    const m = { regions: [region(), region('cape-town')] };
    expect(parseManifest(m)).toEqual(m);
  });

  it.each([
    ['null', null],
    ['an empty object', {}],
    ['regions that are not a list', { regions: 'x' }],
    ['a region with three files', { regions: [region('hex-river', { files: ['trails', 'contours', 'hillshade'].map((n) => file(n)) })] }],
    ['a file with a negative size', { regions: [region('hex-river', { files: ['trails', 'contours', 'hillshade', 'terrain'].map((n, i) => file(n, i === 2 ? -1 : 5)) })] }],
    ['a file under another name', { regions: [region('hex-river', { files: ['trails', 'contours', 'hillshade', 'roads'].map((n) => file(n)) })] }],
    ['a region the app does not know', { regions: [region('gauteng')] }],
    ['a region with no version', { regions: [region('hex-river', { version: '' })] }],
    ['the same region twice', { regions: [region(), region()] }]
  ])('rejects %s', (_name, value) => {
    expect(parseManifest(value)).toBeNull();
  });
});

describe('tileFileUrl', () => {
  it('is the public address of a region file', () => {
    expect(TILE_HOST).toBe('https://spoorsny.app');
    expect(tileFileUrl('trails', 'hex-river')).toBe('https://spoorsny.app/tiles/trails-hex-river.pmtiles');
  });
});
