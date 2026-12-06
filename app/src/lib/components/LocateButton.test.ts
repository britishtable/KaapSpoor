import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import LocateButton from './LocateButton.svelte';
import { regionById } from '$lib/map/region';

describe('LocateButton', () => {
  it('offers to show where you are when off', () => {
    render(LocateButton, { on: false, following: false, problem: null, elsewhere: null, ontoggle: vi.fn(), onswitch: vi.fn() });
    expect(screen.getByRole('button', { name: 'Show where I am' })).toBeTruthy();
  });

  it('offers to switch when the fix is in another region', async () => {
    const onswitch = vi.fn();
    render(LocateButton, { on: true, following: true, problem: null, elsewhere: regionById('hex-river'), ontoggle: vi.fn(), onswitch });
    await fireEvent.click(screen.getByRole('button', { name: "You're in Hex River — switch?" }));
    expect(onswitch).toHaveBeenCalledWith(regionById('hex-river'));
  });

  it('recentres rather than stopping once the map has been dragged away', () => {
    render(LocateButton, { on: true, following: false, problem: null, elsewhere: null, ontoggle: vi.fn(), onswitch: vi.fn() });
    expect(screen.getByRole('button', { name: 'Centre on me' })).toBeTruthy();
  });

  it('says why there is no dot', () => {
    render(LocateButton, { on: true, following: true, problem: 'denied', elsewhere: null, ontoggle: vi.fn(), onswitch: vi.fn() });
    expect(screen.getByRole('status').textContent).toMatch(/Location is off for KaapSpoor|Location is off for this site/);
  });
});
