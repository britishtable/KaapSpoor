import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const FILE = 'kaapspoor-data.json';

/**
 * Writes the export to the app's cache directory and opens the phone's share sheet on it.
 * Closing the sheet without sharing is not a failure; anything else is.
 */
export async function shareExport(json: string): Promise<void> {
	const { uri } = await Filesystem.writeFile({
		path: FILE,
		data: json,
		directory: Directory.Cache,
		encoding: Encoding.UTF8
	});
	try {
		await Share.share({ title: 'KaapSpoor data', files: [uri] });
	} catch (e) {
		// Android rejects a dismissed sheet with "Share canceled".
		const message = e instanceof Error ? e.message : String(e);
		if (/cancel/i.test(message)) return;
		throw e;
	}
}
