import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import type { PackFs } from '../map/packs';

/**
 * Pack files in the app's own data directory. Filesystem.downloadFile is deprecated in favour
 * of @capacitor/file-transfer but still works in 8.x; it streams to disk natively, so a 60 MB
 * pack never passes through the WebView while downloading.
 */
export const nativePackFs: PackFs = {
	async exists(path) {
		try {
			const s = await Filesystem.stat({ path, directory: Directory.Data });
			return s.size > 0 ? s.uri : null;
		} catch {
			return null;
		}
	},
	async download(url, path, onProgress) {
		const tmp = `${path}.part`;
		// The Android downloader opens a plain FileOutputStream and ignores `recursive`, so a
		// missing folder fails the download at once ("Download failed" before any progress).
		const dir = path.split('/').slice(0, -1).join('/');
		if (dir) {
			await Filesystem.mkdir({ path: dir, directory: Directory.Data, recursive: true }).catch(() => {
				/* already there */
			});
		}
		const listener = await Filesystem.addListener('progress', (p) => {
			if (p.url === url && p.contentLength > 0) onProgress(p.bytes / p.contentLength);
		});
		try {
			await Filesystem.downloadFile({ url, path: tmp, directory: Directory.Data, progress: true, recursive: true });
			// Only a complete download takes the real name, so a dropped connection never
			// leaves a truncated pack that looks ready.
			await Filesystem.rename({ from: tmp, to: path, directory: Directory.Data, toDirectory: Directory.Data });
			return (await Filesystem.getUri({ path, directory: Directory.Data })).uri;
		} finally {
			await listener.remove();
		}
	},
	async remove(path) {
		await Filesystem.deleteFile({ path, directory: Directory.Data }).catch(() => {});
	},
	toUrl: (uri) => Capacitor.convertFileSrc(uri)
};
