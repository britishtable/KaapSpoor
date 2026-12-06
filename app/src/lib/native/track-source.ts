import { registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import type { TrackSource } from '../track/recorder';
import { MIN_STEP_M } from '../track/track';

// The package ships types only: the plugin is registered by name, as its README says.
const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

/**
 * Fixes from Android's background location service, so the track keeps recording with the
 * screen off. Setting backgroundMessage is what starts the foreground service and its
 * notification. Fixes arrive in late batches while backgrounded; their own `time` is kept.
 */
export const nativeTrackSource: TrackSource = {
	async start(onFix, onError, stepM = MIN_STEP_M) {
		const id = await BackgroundGeolocation.addWatcher(
			{
				backgroundTitle: 'KaapSpoor',
				backgroundMessage: 'Recording your track',
				requestPermissions: true,
				stale: false,
				distanceFilter: stepM
			},
			(location, error) => {
				if (error) {
					onError(
						error.code === 'NOT_AUTHORIZED'
							? "Location is off for KaapSpoor, so the track can't record. Allow it in the phone's settings."
							: `The track couldn't get a fix: ${error.message}`
					);
					return;
				}
				if (location) {
					onFix({
						lon: location.longitude,
						lat: location.latitude,
						at: location.time ?? Date.now(),
						accuracy: location.accuracy,
						alt: location.altitude ?? undefined
					});
				}
			}
		);
		return async () => {
			await BackgroundGeolocation.removeWatcher({ id });
		};
	}
};
