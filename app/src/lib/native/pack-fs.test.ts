import { beforeEach, expect, it, vi } from 'vitest';

const calls: string[] = [];
const fs = vi.hoisted(() => ({
  mkdir: vi.fn(), downloadFile: vi.fn(), rename: vi.fn(), getUri: vi.fn(), addListener: vi.fn(), stat: vi.fn(), deleteFile: vi.fn(),
  readFile: vi.fn(), writeFile: vi.fn(), rmdir: vi.fn()
}));
vi.mock('@capacitor/filesystem', () => ({ Filesystem: fs, Directory: { Data: 'DATA' }, Encoding: { UTF8: 'utf8' } }));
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

it('gives the size of a file, and null for one that is not there', async () => {
  fs.stat.mockReset().mockResolvedValueOnce({ size: 42, uri: 'file:///x' }).mockRejectedValueOnce(new Error('File does not exist'));
  await expect(nativePackFs.size('packs/a.pmtiles')).resolves.toBe(42);
  await expect(nativePackFs.size('packs/b.pmtiles')).resolves.toBeNull();
});

it('reads a text file, and null for one that is not there', async () => {
  fs.readFile.mockReset().mockResolvedValueOnce({ data: '{"version":"v"}' }).mockRejectedValueOnce(new Error('File does not exist'));
  await expect(nativePackFs.readText('packs/map-a/pack.json')).resolves.toBe('{"version":"v"}');
  await expect(nativePackFs.readText('packs/map-b/pack.json')).resolves.toBeNull();
  expect(fs.readFile).toHaveBeenCalledWith({ path: 'packs/map-a/pack.json', directory: 'DATA', encoding: 'utf8' });
});

it('writes a text file, making its folder', async () => {
  fs.writeFile.mockReset().mockResolvedValue({ uri: 'file:///x' });
  await nativePackFs.writeText('packs/map-a/pack.json', '{}');
  expect(fs.writeFile).toHaveBeenCalledWith({ path: 'packs/map-a/pack.json', directory: 'DATA', data: '{}', encoding: 'utf8', recursive: true });
});

it('removes a folder and all in it, and does not mind one that is not there', async () => {
  fs.rmdir.mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Directory does not exist'));
  await expect(nativePackFs.removeDir('packs/map-a')).resolves.toBeUndefined();
  await expect(nativePackFs.removeDir('packs/map-b')).resolves.toBeUndefined();
  expect(fs.rmdir).toHaveBeenCalledWith({ path: 'packs/map-a', directory: 'DATA', recursive: true });
});

it('moves a folder', async () => {
  await nativePackFs.moveDir('packs/map-a.new', 'packs/map-a');
  expect(fs.rename).toHaveBeenCalledWith({ from: 'packs/map-a.new', to: 'packs/map-a', directory: 'DATA', toDirectory: 'DATA' });
});
