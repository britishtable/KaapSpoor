import { beforeEach, expect, it, vi } from 'vitest';

const calls: string[] = [];
const fs = vi.hoisted(() => ({
  mkdir: vi.fn(), downloadFile: vi.fn(), rename: vi.fn(), getUri: vi.fn(), addListener: vi.fn(), stat: vi.fn(), deleteFile: vi.fn()
}));
vi.mock('@capacitor/filesystem', () => ({ Filesystem: fs, Directory: { Data: 'DATA' } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { convertFileSrc: (u: string) => u } }));

import { nativePackFs } from './pack-fs';

beforeEach(() => {
  calls.length = 0;
  fs.mkdir.mockReset().mockImplementation(async () => { calls.push('mkdir'); });
  fs.downloadFile.mockReset().mockImplementation(async () => { calls.push('download'); return {}; });
  fs.rename.mockReset().mockResolvedValue(undefined);
  fs.getUri.mockReset().mockResolvedValue({ uri: 'file:///data/packs/x.pmtiles' });
  fs.addListener.mockReset().mockResolvedValue({ remove: async () => {} });
});

it("makes the packs folder first: Android's downloader does not create folders", async () => {
  await nativePackFs.download('https://x/y.pmtiles', 'packs/x.pmtiles', () => {});
  expect(calls).toEqual(['mkdir', 'download']);
  expect(fs.mkdir).toHaveBeenCalledWith({ path: 'packs', directory: 'DATA', recursive: true });
});

it('carries on when the packs folder already exists', async () => {
  fs.mkdir.mockRejectedValue(new Error('Directory exists'));
  await expect(nativePackFs.download('https://x/y.pmtiles', 'packs/x.pmtiles', () => {})).resolves.toBe('file:///data/packs/x.pmtiles');
});
