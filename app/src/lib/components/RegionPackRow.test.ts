import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writable } from 'svelte/store';
import type { RegionPackState } from '$lib/map/region-packs';

const h = vi.hoisted(() => ({
  download: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  stores: {} as { packs: import('svelte/store').Writable<Record<string, unknown>>; on: import('svelte/store').Writable<boolean> }
}));
vi.mock('$lib/map/region-packs', async () => {
  const { writable } = await import('svelte/store');
  h.stores.packs = writable({});
  h.stores.on = writable(true);
  return {
    regionPacks: h.stores.packs,
    regionPacksOn: h.stores.on,
    usedBytes: writable(0),
    offeredRegions: writable([{ id: 'cape-winelands', bytes: 45_738_611, version: 'v2', files: [] }]),
    downloadRegionPack: h.download,
    deleteRegionPack: h.remove
  };
});

import RegionPackRow from './RegionPackRow.svelte';

const put = (s: RegionPackState | undefined) => h.stores.packs.set(s ? { 'cape-winelands': s } : {});
const show = (via: 'wifi' | 'cellular' | 'none' | 'unknown' = 'wifi') =>
  render(RegionPackRow, { regionId: 'cape-winelands', connection: async () => via });

beforeEach(() => {
  h.download.mockClear();
  h.remove.mockClear();
  h.stores.on.set(true);
  put({ status: 'absent', progress: 0 });
});

describe('RegionPackRow', () => {
  it('offers a region that is not on the phone, with its size', () => {
    show();
    expect(screen.getByText('Cape Winelands')).toBeTruthy();
    expect(screen.getByText('Not downloaded')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download (46 MB)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('offers nothing until the phone has been searched, so a region on it never reads as not downloaded', () => {
    put(undefined);
    show();
    expect(screen.getByText('Cape Winelands')).toBeTruthy();
    expect(screen.getByText('Checking…')).toBeTruthy();
    expect(screen.queryByText('Not downloaded')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('starts at once on Wi-Fi', async () => {
    show('wifi');
    await fireEvent.click(screen.getByRole('button', { name: 'Download (46 MB)' }));
    await waitFor(() => expect(h.download).toHaveBeenCalledWith('cape-winelands'));
    expect(screen.queryByText(/mobile data/)).toBeNull();
  });

  it.each(['cellular', 'unknown'] as const)('asks first on %s, and downloads on yes', async (via) => {
    show(via);
    await fireEvent.click(screen.getByRole('button', { name: 'Download (46 MB)' }));
    expect(await screen.findByText('You are on mobile data. Download 46 MB?')).toBeTruthy();
    expect(h.download).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(h.download).toHaveBeenCalledWith('cape-winelands');
    expect(screen.queryByText(/mobile data/)).toBeNull();
  });

  it('asks on mobile data, and does nothing on Cancel', async () => {
    show('cellular');
    await fireEvent.click(screen.getByRole('button', { name: 'Download (46 MB)' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(h.download).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Download (46 MB)' })).toBeTruthy();
  });

  it('says there is no signal, and starts nothing', async () => {
    show('none');
    await fireEvent.click(screen.getByRole('button', { name: 'Download (46 MB)' }));
    expect(await screen.findByText('No signal. Connect to download this map.')).toBeTruthy();
    expect(h.download).not.toHaveBeenCalled();
  });

  it('shows a download under way, with no buttons', () => {
    put({ status: 'downloading', progress: 0.372 });
    show();
    expect(screen.getByRole('status').textContent).toBe('Downloading… 37%');
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a region on the phone, and deletes it', async () => {
    put({ status: 'ready', progress: 1, version: 'v2', bytes: 45_738_611 });
    show();
    expect(screen.getByText('On this phone · 46 MB')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Download|Update/ })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(h.remove).toHaveBeenCalledWith('cape-winelands');
  });

  it('offers a newer map while the old one stays on the phone', async () => {
    put({ status: 'ready', progress: 1, version: 'v1', bytes: 40_000_000, updateTo: 'v2' });
    show('wifi');
    expect(screen.getByText('On this phone · 40 MB')).toBeTruthy();
    expect(screen.getByText(/stays in use until the new one has downloaded/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Update (46 MB)' }));
    await waitFor(() => expect(h.download).toHaveBeenCalledWith('cape-winelands'));
  });

  it('says a download failed, and offers another try', () => {
    put({ status: 'error', progress: 0, error: 'connection lost' });
    show();
    expect(screen.getByText('Download failed: connection lost')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again (46 MB)' })).toBeTruthy();
  });

  it('says an update failed, keeping the map that is on the phone', () => {
    put({ status: 'ready', progress: 1, version: 'v1', bytes: 40_000_000, updateTo: 'v2', error: 'connection lost' });
    show();
    expect(screen.getByText('On this phone · 40 MB')).toBeTruthy();
    expect(screen.getByText('Download failed: connection lost')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again (46 MB)' })).toBeTruthy();
  });

  it('is not there on the website', () => {
    h.stores.on.set(false);
    const { container } = show();
    expect(container.textContent?.trim()).toBe('');
  });

  it('is not there for a region the manifest does not offer', () => {
    const { container } = render(RegionPackRow, { regionId: 'cederberg', connection: async () => 'wifi' as const });
    expect(container.textContent?.trim()).toBe('');
  });

  it('keeps a region that is on the phone but no longer offered, to be deleted and nothing else', async () => {
    h.stores.packs.set({ cederberg: { status: 'ready', progress: 1, version: 'v1', bytes: 29_426_618, updateTo: 'v2' } });
    render(RegionPackRow, { regionId: 'cederberg', connection: async () => 'wifi' as const });
    expect(screen.getByText('Cederberg')).toBeTruthy();
    expect(screen.getByText('On this phone · 29 MB')).toBeTruthy();
    expect(screen.getByText('This map is no longer offered. Delete it to free the space.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Download|Update|Try again/ })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(h.remove).toHaveBeenCalledWith('cederberg');
  });

  it('names a map kept from an older app by its folder when the app no longer knows the region', () => {
    h.stores.packs.set({ 'old-place': { status: 'ready', progress: 1, version: 'unknown', bytes: 70_000_000 } });
    render(RegionPackRow, { regionId: 'old-place', connection: async () => 'wifi' as const });
    expect(screen.getByText('Old place')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
  });
});
