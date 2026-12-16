import { describe, it, expect } from 'vitest';
import { get } from 'svelte/store';
import { purposeState, resetPurposeState, setPurposeState } from './purpose-state';

describe('purposeState', () => {
  it('is Everything again once reset, so a purpose never waits for the next home page', () => {
    setPurposeState({ id: 'scrambles', grades: { lo: 3, hi: 4 } });
    expect(get(purposeState).id).toBe('scrambles');
    resetPurposeState();
    expect(get(purposeState)).toEqual({ id: null, grades: { lo: 1, hi: 5 } });
  });
});
