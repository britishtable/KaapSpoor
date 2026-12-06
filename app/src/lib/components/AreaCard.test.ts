import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { selection, clearSelection } from '../map/selection';
import AreaCard from './AreaCard.svelte';
import { AREAS, ENTRIES } from './area-fixtures.test-helpers';

const silvermine = AREAS.find((a) => a.id === 'peninsula--silvermine')!;
const titleOf = (id: string) => ENTRIES.find((e) => e.id === id)?.title ?? id;

describe('AreaCard', () => {
  it('shows the name, the summary line, the overview and three popular titles', () => {
    render(AreaCard, { area: silvermine, entries: ENTRIES, titleOf, explore: false, onexplore: () => {} });
    expect(screen.getByRole('heading', { name: 'Silvermine' })).toBeTruthy();
    // Whole-line textContent: Svelte 5 trims edge whitespace, so per-piece
    // matching would pass on "3 routes·grades 1–5".
    expect(screen.getByTestId('area-summary').textContent).toBe('3 routes · grades 1–5');
    expect(screen.getByText('Silvermine overview.')).toBeTruthy();
    const popular = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(popular).toEqual(['Circuit of the Ridges', 'Steenberg Buttress', 'Kalk Bay Kam']);
  });

  it('shows no Explore button unless asked', () => {
    render(AreaCard, { area: silvermine, entries: ENTRIES, titleOf, explore: false, onexplore: () => {} });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers Explore {short} when explore is set, and calls onexplore', async () => {
    const onexplore = vi.fn();
    render(AreaCard, { area: silvermine, entries: ENTRIES, titleOf, explore: true, onexplore });
    await fireEvent.click(screen.getByRole('button', { name: 'Explore Silvermine' }));
    expect(onexplore).toHaveBeenCalledOnce();
  });

  it('says a single grade once, and leaves grades out when there are none', () => {
    const one = [ENTRIES[4]];
    const { unmount } = render(AreaCard, { area: silvermine, entries: one, titleOf, explore: false, onexplore: () => {} });
    expect(screen.getByTestId('area-summary').textContent).toBe('1 route · grade 1');
    unmount();
    const hout = AREAS.find((a) => a.id === 'peninsula--hout-bay')!;
    render(AreaCard, { area: hout, entries: ENTRIES, titleOf, explore: false, onexplore: () => {} });
    expect(screen.getByTestId('area-summary').textContent).toBe('1 route');
  });

  describe('with choosable picks', () => {
    afterEach(() => clearSelection());

    it('lists the popular picks as route rows that select their route', async () => {
      render(AreaCard, {
        area: silvermine, entries: ENTRIES, titleOf, explore: false, onexplore: () => {},
        choosable: true, doneIds: new Set(['peninsula--silvermine--b'])
      });
      const rows = screen.getAllByTestId('route-link');
      expect(rows.map((r) => r.querySelector('.title')?.textContent)).toEqual([
        'Circuit of the Ridges', 'Steenberg Buttress', 'Kalk Bay Kam'
      ]);
      // Done routes read as done here as everywhere else.
      expect(rows[1].querySelector('[aria-label="done"]')).not.toBeNull();
      await fireEvent.click(rows[0]);
      expect(get(selection).selectedId).toBe('peninsula--silvermine--a');
    });

    it('keeps the picks as plain text when not choosable (the floating card cannot take a click)', () => {
      render(AreaCard, { area: silvermine, entries: ENTRIES, titleOf, explore: false, onexplore: () => {} });
      expect(screen.queryAllByTestId('route-link')).toHaveLength(0);
    });
  });
});
