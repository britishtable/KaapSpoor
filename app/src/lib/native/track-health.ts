import type { RecordingHealth } from '../track/health';
import { TrackRecorder } from './track-recorder-plugin';

/** The phone's settings that bear on a recording, read now. */
export async function trackHealth(): Promise<RecordingHealth> {
	const h = await TrackRecorder.health();
	return { notifications: h.notifications, batteryUnrestricted: h.batteryUnrestricted, powerSave: h.powerSave };
}

/** Android's own question. It asks at most twice, ever: after that it answers no without asking. */
export async function askNotifications(): Promise<void> {
	await TrackRecorder.requestNotifications();
}

/** Opens Spoorsny's page in the phone's settings: battery use and notifications are both there. */
export async function openAppSettings(): Promise<void> {
	await TrackRecorder.openBatterySettings();
}

/** Opens the share sheet on the log of the current recording and the one before. */
export async function shareRecordingLog(): Promise<void> {
	await TrackRecorder.shareLog();
}
