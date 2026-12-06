import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import LayersSheet from './LayersSheet.svelte';
import { layerVisibility, ALL_ON } from '$lib/map/layer-groups';
import { imagery } from '$lib/map/imagery';
import { currentRegion, regionById } from '$lib/map/region';

beforeEach(() => {
  layerVisibility.set({ ...ALL_ON });
  imagery.set('map');
  currentRegion.set(regionById('hex-river'));
});

describe('LayersSheet', () => {
  it('is closed until its button is tapped', async () => {
    render(LayersSheet);
    expect(screen.queryByRole('checkbox', { name: 'Peaks' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    expect(screen.getByRole('checkbox', { name: 'Peaks' })).toBeTruthy();
  });

  it('turns a group off', async () => {
    render(LayersSheet);
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Huts and shelters' }));
    expect(get(layerVisibility).huts).toBe(false);
    expect(get(layerVisibility).peaks).toBe(true);
  });

  it('explains what each layer shows, in sections', async () => {
    render(LayersSheet);
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    for (const h of ['Landmarks', 'Lines', 'Ground']) expect(screen.getByRole('heading', { name: h })).toBeTruthy();
    expect(screen.getByText(/Dashed purple: approximate/)).toBeTruthy();
    expect(screen.getByText(/teeth point downhill/)).toBeTruthy();
  });

  it('closes with Done', async () => {
    render(LayersSheet);
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('checkbox', { name: /Peaks/ })).toBeNull();
  });

  it('starts on the drawn map', async () => {
    render(LayersSheet);
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    expect((screen.getByRole('radio', { name: /^Map/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('asks before streaming online imagery over mobile data', async () => {
    render(LayersSheet);
    await fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    await fireEvent.click(screen.getByRole('radio', { name: /Satellite \(online\)/ }));
    expect(get(imagery)).toBe('map');
    expect(screen.getByText(/uses mobile data/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Use online imagery' }));
    expect(get(imagery)).toBe('sat-online');
  });
});
