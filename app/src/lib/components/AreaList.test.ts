import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, it, expect, vi } from 'vitest';
import AreaList from './AreaList.svelte';
import { AREAS, ENTRIES } from './area-fixtures.test-helpers';
import { areaSummary } from '../data/area-map';

const top = AREAS.filter((a) => a.parent === null);

describe('AreaList', () => {
  it('renders one row per area, in file order, with counts from areaSummary', () => {
    render(AreaList, { areas: top, entries: ENTRIES, onhover: () => {}, onchoose: () => {} });
    const rows = screen.getAllByRole('button');
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.querySelector('.name')?.textContent)).toEqual([
      'Table Mountain', 'Hout Bay', "Chapman's Peak", 'Silvermine', "Simon's Town"
    ]);
    const counts = rows.map((r) => Number(r.querySelector('.count')?.textContent));
    expect(counts).toEqual(top.map((a) => areaSummary(ENTRIES, a.id).routes));
    expect(counts).toEqual([3, 1, 0, 3, 0]);
  });

  it('names each row with its count, for a screen reader', () => {
    render(AreaList, { areas: top, entries: ENTRIES, onhover: () => {}, onchoose: () => {} });
    expect(screen.getByRole('button', { name: 'Silvermine, 3 routes' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hout Bay, 1 route' })).toBeTruthy();
  });

  it('reports hover, focus and choice by area id', async () => {
    const onhover = vi.fn();
    const onchoose = vi.fn();
    render(AreaList, { areas: top, entries: ENTRIES, onhover, onchoose });
    const row = screen.getByRole('button', { name: /Silvermine/ });
    await fireEvent.mouseEnter(row);
    expect(onhover).toHaveBeenLastCalledWith('peninsula--silvermine', expect.anything());
    await fireEvent.mouseLeave(row);
    expect(onhover).toHaveBeenLastCalledWith(null, null);
    await fireEvent.focus(row);
    expect(onhover).toHaveBeenLastCalledWith('peninsula--silvermine', expect.anything());
    await fireEvent.click(row);
    expect(onchoose).toHaveBeenCalledWith('peninsula--silvermine');
  });

  it('paints each swatch in its area colour', () => {
    render(AreaList, { areas: top, entries: ENTRIES, onhover: () => {}, onchoose: () => {} });
    const swatch = screen.getByRole('button', { name: /Table Mountain/ }).querySelector('.swatch') as HTMLElement;
    expect(swatch.style.background).toBe('rgb(156, 91, 60)');
  });
});
