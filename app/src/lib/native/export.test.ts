import { beforeEach, expect, it, vi } from 'vitest';

const fs = vi.hoisted(() => ({ writeFile: vi.fn() }));
const share = vi.hoisted(() => ({ share: vi.fn() }));
vi.mock('@capacitor/filesystem', () => ({
	Filesystem: { writeFile: fs.writeFile },
	Directory: { Cache: 'CACHE' },
	Encoding: { UTF8: 'utf8' }
}));
vi.mock('@capacitor/share', () => ({ Share: { share: share.share } }));

import { shareExport, shareFile } from './export';

beforeEach(() => {
	fs.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/kaapspoor-data.json' });
	share.share.mockReset().mockResolvedValue({});
});

it('writes the text as UTF-8 to the cache directory and shares that file', async () => {
	await shareExport('{"a":"é"}');
	expect(fs.writeFile).toHaveBeenCalledWith({
		path: 'kaapspoor-data.json',
		data: '{"a":"é"}',
		directory: 'CACHE',
		encoding: 'utf8'
	});
	expect(share.share).toHaveBeenCalledWith(
		expect.objectContaining({ files: ['file:///cache/kaapspoor-data.json'] })
	);
});

it('a cancelled share resolves', async () => {
	share.share.mockRejectedValue(new Error('Share canceled'));
	await expect(shareExport('{}')).resolves.toBeUndefined();
});

it('any other share failure rejects', async () => {
	share.share.mockRejectedValue(new Error('No activity found'));
	await expect(shareExport('{}')).rejects.toThrow('No activity found');
});

it('a write failure rejects and shares nothing', async () => {
	fs.writeFile.mockRejectedValue(new Error('disk full'));
	await expect(shareExport('{}')).rejects.toThrow('disk full');
	expect(share.share).not.toHaveBeenCalled();
});

it('shares any named file, such as a GPX track', async () => {
	fs.writeFile.mockResolvedValue({ uri: 'file:///cache/track.gpx' });
	await shareFile('track.gpx', '<gpx/>', 'KaapSpoor track');
	expect(fs.writeFile).toHaveBeenCalledWith(expect.objectContaining({ path: 'track.gpx', data: '<gpx/>' }));
	expect(share.share).toHaveBeenCalledWith({ title: 'KaapSpoor track', files: ['file:///cache/track.gpx'] });
});
