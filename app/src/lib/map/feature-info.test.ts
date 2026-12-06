import { describe, expect, it } from 'vitest';
import { featureInfo } from './feature-info';

describe('featureInfo', () => {
  it('describes a path in plain words', () => {
    expect(featureInfo('paths', { highway: 'path', name: 'Waaihoek path', sac_scale: 'demanding_mountain_hiking', trail_visibility: 'bad' })).toEqual({
      title: 'Waaihoek path',
      lines: ['Footpath', 'Difficulty: demanding mountain hiking (SAC T3)', 'Trail visibility: bad: often hard to see']
    });
  });
  it("does not repeat an unnamed path's kind under its title", () => {
    expect(featureInfo('paths', { highway: 'path' })).toEqual({ title: 'Footpath', lines: [] });
  });
  it('names an unnamed track by what it is', () => {
    expect(featureInfo('paths', { highway: 'track' })).toEqual({ title: 'Track', lines: ['Track (jeep or farm track)'] });
  });
  it('says a stream is seasonal', () => {
    expect(featureInfo('waterways', { waterway: 'stream', name: 'Rooikloof', intermittent: 'yes' })).toEqual({
      title: 'Rooikloof', lines: ['Stream', 'Seasonal: may be dry']
    });
  });
  it('says what a cliff is', () => {
    expect(featureInfo('cliffs', {})).toEqual({ title: 'Cliff', lines: ['Cliff: the teeth point downhill'] });
  });
  it('says access is restricted when OSM says so', () => {
    expect(featureInfo('paths', { highway: 'path', access: 'private' }).lines).toContain('Access: private');
  });
});
