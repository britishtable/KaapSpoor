import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import GradeRangeControl from './GradeRangeControl.svelte';
import type { GradeRange } from '../data/grade';

const mount = (value: GradeRange, stepUp: GradeRange | null = null) => {
  const onchange = vi.fn();
  render(GradeRangeControl, { props: { value, stepUp, onchange } });
  return onchange;
};
const pressed = (n: number) => screen.getByRole('button', { name: String(n) }).getAttribute('aria-pressed');

describe('GradeRangeControl', () => {
  it('is a group labelled Grade, with the range pressed', () => {
    mount({ lo: 2, hi: 4 });
    expect(screen.getByRole('group', { name: 'Grade' })).toBeTruthy();
    expect([1, 2, 3, 4, 5].map(pressed)).toEqual(['false', 'true', 'true', 'true', 'false']);
  });

  it('extends the range, or narrows it, through toggleGrade', async () => {
    const onchange = mount({ lo: 2, hi: 4 });
    await fireEvent.click(screen.getByRole('button', { name: '5' }));
    expect(onchange).toHaveBeenLastCalledWith({ lo: 2, hi: 5 });
    await fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(onchange).toHaveBeenLastCalledWith({ lo: 3, hi: 3 });
  });

  it('offers a step up when it differs from the range', async () => {
    const onchange = mount({ lo: 2, hi: 3 }, { lo: 4, hi: 4 });
    await fireEvent.click(screen.getByRole('button', { name: 'A step up' }));
    expect(onchange).toHaveBeenCalledWith({ lo: 4, hi: 4 });
  });

  it('offers none without one, or when it is the range already', () => {
    mount({ lo: 4, hi: 4 }, null);
    expect(screen.queryByRole('button', { name: 'A step up' })).toBeNull();
  });

  it('offers none when it equals the range', () => {
    mount({ lo: 4, hi: 4 }, { lo: 4, hi: 4 });
    expect(screen.queryByRole('button', { name: 'A step up' })).toBeNull();
  });
});
