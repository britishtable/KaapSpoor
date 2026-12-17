import { render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import LocateButton from './LocateButton.svelte';

describe('LocateButton', () => {
  it('offers to show where you are when off', () => {
    render(LocateButton, { on: false, following: false, problem: null, ontoggle: vi.fn() });
    expect(screen.getByRole('button', { name: 'Show where I am' })).toBeTruthy();
  });

  it('never asks to switch region: the map goes wherever the position is', () => {
    // The camera was once held inside a region, so a fix in another was offered as a switch.
    render(LocateButton, { on: true, following: true, problem: null, ontoggle: vi.fn() });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText(/switch/i)).toBeNull();
  });

  it('recentres rather than stopping once the map has been dragged away', () => {
    render(LocateButton, { on: true, following: false, problem: null, ontoggle: vi.fn() });
    expect(screen.getByRole('button', { name: 'Centre on me' })).toBeTruthy();
  });

  it('says why there is no dot', () => {
    render(LocateButton, { on: true, following: true, problem: 'denied', ontoggle: vi.fn() });
    expect(screen.getByRole('status').textContent).toMatch(/Location is off for Spoorsny|Location is off for this site/);
  });
});
