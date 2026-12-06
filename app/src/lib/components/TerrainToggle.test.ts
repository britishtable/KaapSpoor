import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import TerrainToggle from './TerrainToggle.svelte';
import { terrain3d } from '$lib/map/terrain';

beforeEach(() => terrain3d.set(false));

describe('TerrainToggle', () => {
  it('starts flat and turns 3D on and off', async () => {
    render(TerrainToggle);
    const button = screen.getByRole('button', { name: '3D' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await fireEvent.click(button);
    expect(get(terrain3d)).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(button);
    expect(get(terrain3d)).toBe(false);
  });
});
