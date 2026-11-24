import { setSource } from '../position/live';
import { nativeSource } from './position';

/** What the Android app sets up as it starts. Loaded only there, so the website bundles none of it. */
export async function startNative(): Promise<void> {
	setSource(nativeSource);
}
