import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import RegionSwitch from './RegionSwitch.svelte';
import { currentRegion, regionById } from '$lib/map/region';

beforeEach(() => currentRegion.set(regionById('cape-town')));

describe('RegionSwitch', () => {
  it('offers every region and marks the current one', () => {
    render(RegionSwitch);
    expect(screen.getByRole('button', { name: 'Cape Town' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Hex River' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('switches the map to the region tapped', async () => {
    render(RegionSwitch);
    await fireEvent.click(screen.getByRole('button', { name: 'Hex River' }));
    expect(get(currentRegion).id).toBe('hex-river');
  });
});
