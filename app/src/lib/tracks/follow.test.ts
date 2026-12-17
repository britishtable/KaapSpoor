import { describe, expect, it } from 'vitest';
import { followCoords, hops } from './follow';
import type { SavedTrack } from './store';

const t = {
  segments: [
    [[1, 1, 100, null], [2, 2, null, null]],
    [[5, 5, null, 9], [6, 6, 300, 10]]
  ]
} as Pick<SavedTrack, 'segments'>;

describe('following a saved track', () => {
  it('walks the segments in order as one line, heights kept where there are any', () => {
    expect(followCoords(t, false)).toEqual([[1, 1, 100], [2, 2], [5, 5], [6, 6, 300]]);
  });
  it('walks it backwards when asked', () => {
    expect(followCoords(t, true)).toEqual([[6, 6, 300], [5, 5], [2, 2], [1, 1, 100]]);
  });
  it('names each gap between segments as a straight hop, in the direction walked', () => {
    expect(hops(t, false)).toEqual([[[2, 2], [5, 5]]]);
    expect(hops(t, true)).toEqual([[[5, 5], [2, 2]]]);
    expect(hops({ segments: [t.segments[0]] }, false)).toEqual([]);
  });
});
