import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import MapToolbar from './MapToolbar.svelte';
import { currentRegion, regionById } from '$lib/map/region';

beforeEach(() => currentRegion.set(regionById('cape-town')));

describe('MapToolbar', () => {
  it('shows the region as one chip, and switches region from its menu', async () => {
    render(MapToolbar);
    await fireEvent.click(screen.getByRole('button', { name: /Region: Cape Town/ }));
    await fireEvent.click(screen.getByRole('menuitemradio', { name: 'Hex River' }));
    expect(get(currentRegion).id).toBe('hex-river');
    expect(screen.queryByRole('menuitemradio', { name: 'Hex River' })).toBeNull();
  });

  it('keeps Settings and Account in a menu', async () => {
    render(MapToolbar);
    await fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Account' })).toBeTruthy();
  });

  it('has 3D and Layers as buttons', () => {
    render(MapToolbar);
    expect(screen.getByRole('button', { name: '3D' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Layers' })).toBeTruthy();
  });
});
