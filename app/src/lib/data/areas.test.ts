import { describe, it, expect } from 'vitest';
import { humanizeArea } from './areas';

describe('humanizeArea', () => {
  it('turns a slug segment into a label', () => {
    expect(humanizeArea('atlantic-west')).toBe('Atlantic West');
  });
});
