import { describe, expect, it } from 'vitest';
import { needsAttention, type RecordingHealth } from './health';

const ok: RecordingHealth = { notifications: true, batteryUnrestricted: true, powerSave: false };

describe('whether the phone is set up to record undisturbed', () => {
  it('needs nothing when notifications are on, battery use is unrestricted and power saving is off', () => {
    expect(needsAttention(ok)).toBe(false);
  });
  it.each([
    ['notifications are off', { ...ok, notifications: false }],
    ['battery use is restricted', { ...ok, batteryUnrestricted: false }],
    ['power saving is on', { ...ok, powerSave: true }]
  ])('needs attention when %s', (_name, h) => {
    expect(needsAttention(h)).toBe(true);
  });
});
