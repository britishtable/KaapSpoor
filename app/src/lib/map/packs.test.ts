import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const registered: [string, string][] = [];
vi.mock('./tiles', () => ({
  registerArchive: (k: string, u: string) => registered.push([k, u]),
  unregisterArchive: vi.fn()
}));

let mod: typeof import('./packs');
function fakeFs(present = false) {
  const files = new Set<string>(present ? ['packs/satellite-hex-river.pmtiles'] : []);
  return {
    files,
    async exists(path: string) { return files.has(path) ? `file:///data/${path}` : null; },
    async download(_url: string, path: string, onProgress: (f: number) => void) {
      onProgress(0.5); files.add(path); return `file:///data/${path}`;
    },
    async remove(path: string) { files.delete(path); },
    toUrl: (uri: string) => uri.replace('file:///', 'https://localhost/_capacitor_file_/'),
    // Only downloaded regions use these (region-packs.ts).
    async size() { return null; },
    async readText() { return null; },
    async writeText() {},
    async removeDir() {},
    async moveDir() {},
    async listDir() {
      return [];
    }
  };
}

beforeEach(async () => {
  registered.length = 0;
  vi.resetModules();
  mod = await import('./packs');
});

describe('satellite packs', () => {
  it('knows a pack is absent and serves nothing', async () => {
    mod.configurePacks(fakeFs(false));
    await mod.checkPack('hex-river');
    expect(get(mod.packs)['hex-river']).toMatchObject({ state: 'absent' });
    expect(registered).toEqual([]);
  });

  it('serves a pack already on the phone', async () => {
    mod.configurePacks(fakeFs(true));
    await mod.checkPack('hex-river');
    expect(get(mod.packs)['hex-river']).toMatchObject({ state: 'ready' });
    expect(registered).toEqual([['/packs/satellite-hex-river.pmtiles', 'https://localhost/_capacitor_file_/data/packs/satellite-hex-river.pmtiles']]);
  });

  it('downloads only when asked, then serves it', async () => {
    const fs = fakeFs(false);
    const download = vi.spyOn(fs, 'download');
    mod.configurePacks(fs);
    await mod.checkPack('hex-river');
    expect(download).not.toHaveBeenCalled();
    await mod.downloadPack('hex-river');
    expect(download).toHaveBeenCalledOnce();
    expect(get(mod.packs)['hex-river']).toMatchObject({ state: 'ready' });
    expect(registered).toHaveLength(1);
  });

  it('says so when a download fails, and can try again', async () => {
    const fs = fakeFs(false);
    fs.download = async () => { throw new Error('No connection'); };
    mod.configurePacks(fs);
    await mod.downloadPack('hex-river');
    expect(get(mod.packs)['hex-river']).toMatchObject({ state: 'error', error: 'No connection' });
  });

  it('deletes a pack', async () => {
    const fs = fakeFs(true);
    mod.configurePacks(fs);
    await mod.checkPack('hex-river');
    await mod.deletePack('hex-river');
    expect(fs.files.size).toBe(0);
    expect(get(mod.packs)['hex-river']).toMatchObject({ state: 'absent' });
  });
});
