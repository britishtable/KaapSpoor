/** What on the phone could disturb a track recording with the screen off. */
export interface RecordingHealth {
  /** Whether Spoorsny may show notifications: the recording's own one shows it is running. */
  notifications: boolean;
  /** Whether Android leaves the app alone in the background (battery use "Unrestricted"). */
  batteryUnrestricted: boolean;
  /** Whether the phone's own power saving is on. */
  powerSave: boolean;
}

/** Whether the hiker should be told something before a recording starts. */
export function needsAttention(h: RecordingHealth): boolean {
  return !h.notifications || !h.batteryUnrestricted || h.powerSave;
}
