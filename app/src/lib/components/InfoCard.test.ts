import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import InfoCard from './InfoCard.svelte';
import { infoCard, showCard, closeCard } from '$lib/map/info-card';

beforeEach(() => closeCard());

describe('InfoCard', () => {
  it('shows nothing until something is tapped', () => {
    render(InfoCard);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a title, a sub-line, text, extra lines, sources and a link', async () => {
    render(InfoCard);
    showCard({
      title: 'Perry Refuge', sub: 'Hut', text: 'A small shelter.',
      lines: [{ text: 'Water: perennial', tone: 'water' }],
      sources: [{ title: 'Perry Refuge - MCSA', host: 'mcsacapetown.co.za', url: 'https://www.mcsacapetown.co.za/perry-refuge/' }],
      link: { href: '/route/x', label: 'Open route' }
    });
    await Promise.resolve();
    const card = await screen.findByRole('dialog', { name: 'Perry Refuge' });
    expect(card.textContent).toContain('A small shelter.');
    expect(card.textContent).toContain('Water: perennial');
    expect(screen.getByRole('link', { name: 'mcsacapetown.co.za' }).getAttribute('href')).toBe('https://www.mcsacapetown.co.za/perry-refuge/');
    expect(screen.getByRole('link', { name: 'Open route' })).toBeTruthy();
  });

  it('closes', async () => {
    render(InfoCard);
    showCard({ title: 'X' });
    await fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    expect(get(infoCard)).toBeNull();
  });

  it('offers its actions as buttons', async () => {
    const run = vi.fn();
    render(InfoCard);
    showCard({ title: 'Perry Refuge', actions: [{ label: 'Navigate here', run }] });
    await fireEvent.click(await screen.findByRole('button', { name: 'Navigate here' }));
    expect(run).toHaveBeenCalled();
  });
});
