import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MapToolbar from './MapToolbar.svelte';
import { currentRegion, regionById } from '$lib/map/region';
import { emergencyOpen } from '$lib/map/emergency';
import { batterySaver } from '$lib/map/power';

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

  it('opens Emergency first from the menu', async () => {
    emergencyOpen.set(false);
    render(MapToolbar);
    await fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const items = screen.getAllByRole('menuitem');
    expect(items[0].textContent).toContain('Emergency');
    await fireEvent.click(items[0]);
    expect(get(emergencyOpen)).toBe(true);
  });

  it("switches the battery saver and shows today's sunset", async () => {
    batterySaver.set(false);
    render(MapToolbar);
    await fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const sw = screen.getByRole('menuitemcheckbox', { name: /Battery saver/ });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    await fireEvent.click(sw);
    expect(get(batterySaver)).toBe(true);
    expect(screen.getByText(/^Sunset \d\d:\d\d$/)).toBeTruthy();
  });

  it('shows the saved forecast with its age, and updates it on a tap', async () => {
    currentRegion.set(regionById('hex-river'));
    localStorage.setItem('kaapspoor.forecast.hex-river', JSON.stringify({ regionId: 'hex-river', fetchedAt: Date.now() - 5 * 3600_000, heightM: 1700,
      days: [{ date: '2026-12-10', tmin: 5, tmax: 14, rainMm: 6.4, rainPct: 80, windKmh: 49, gustKmh: 81 }] }));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ daily: { time: [], temperature_2m_max: [], temperature_2m_min: [],
      precipitation_sum: [], precipitation_probability_max: [], wind_speed_10m_max: [], wind_gusts_10m_max: [] } })));
    vi.stubGlobal('fetch', fetchMock);
    render(MapToolbar);
    await fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const f = screen.getByRole('region', { name: 'Forecast' });
    expect(f.textContent).toContain('5–14°');
    expect(f.textContent).toContain('6.4 mm');
    expect(f.textContent).toContain('gusts 81');
    expect(f.textContent).toContain('5 h ago');
    await fireEvent.click(screen.getByRole('button', { name: 'Update forecast' }));
    expect(fetchMock).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
