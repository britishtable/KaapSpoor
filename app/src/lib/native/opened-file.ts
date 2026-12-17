import { registerPlugin } from '@capacitor/core';
import type { OpenedFile } from '../tracks/opened';

/**
 * The app's own Android plugin (android/.../track/OpenedFilePlugin.java): when another app
 * opens or shares a file with Spoorsny, Android reads its text and holds it until the page
 * takes it.
 */
interface OpenedFilePlugin {
	take(): Promise<{ file: OpenedFile | null }>;
	addListener(event: 'opened', fn: () => void): Promise<{ remove: () => Promise<void> }>;
}
const OpenedFiles = registerPlugin<OpenedFilePlugin>('OpenedFile');

/** Hands over the file the app was started with, if any, and each one opened after. */
export async function watchOpenedFiles(onFile: (file: OpenedFile) => void): Promise<void> {
	const take = async () => {
		const { file } = await OpenedFiles.take();
		if (file) onFile(file);
	};
	await OpenedFiles.addListener('opened', () => void take().catch(() => {}));
	await take().catch(() => {});
}
