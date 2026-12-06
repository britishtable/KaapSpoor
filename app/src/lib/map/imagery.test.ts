import { describe, expect, it } from 'vitest';
import { imageryLayer, imagerySource, readStoredImagery, ESRI_TILES, PACKS, packKey } from './imagery';
import { regionById } from './region';

describe('imagery choice', () => {
  it('starts on the map', () => {
    expect(readStoredImagery(null)).toBe('map');
  });
  it('remembers offline satellite, which costs nothing', () => {
    expect(readStoredImagery('sat-offline')).toBe('sat-offline');
  });
  it('never comes back on online satellite, so a restart cannot use data unasked', () => {
    expect(readStoredImagery('sat-online')).toBe('map');
  });
});

describe('imagery sources', () => {
  const hex = regionById('hex-river');
  it("streams Esri World Imagery only for the online choice, with Esri's credit", () => {
    const s = imagerySource('sat-online', '', hex) as { tiles: string[]; attribution: string };
    expect(s.tiles).toEqual([ESRI_TILES]);
    expect(s.attribution).toMatch(/Esri/);
  });
  it("reads the downloaded pack for the offline choice, crediting Copernicus", () => {
    const s = imagerySource('sat-offline', '', hex) as { url: string; attribution: string };
    expect(s.url).toBe(`pmtiles://${packKey('hex-river')}`);
    expect(s.attribution).toMatch(/Copernicus Sentinel/);
  });
  it('has no source for the plain map', () => {
    expect(imagerySource('map', '', hex)).toBeNull();
  });
  it('offers an offline pack for Hex River, with its size', () => {
    expect(PACKS['hex-river']?.url).toMatch(/^https:\/\/github\.com\/.+\/releases\/download\/.+\.pmtiles$/);
    expect(PACKS['hex-river']?.bytes).toBeGreaterThan(10_000_000);
  });
  it('draws imagery as a raster layer', () => {
    expect(imageryLayer()).toMatchObject({ id: 'imagery', type: 'raster', source: 'imagery' });
  });
});
