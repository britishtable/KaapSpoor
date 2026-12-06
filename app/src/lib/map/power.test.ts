import { get } from 'svelte/store';
import { describe, expect, it } from 'vitest';
import { batterySaver, trackStepM, liveIntervalMs, readStoredSaver, drainPerHour } from './power';

describe('battery saver', () => {
  it('is off by default and remembered when on', () => {
    expect(readStoredSaver(null)).toBe(false);
    expect(readStoredSaver('1')).toBe(true);
  });
  it('records less often and updates the dot less often when on', () => {
    batterySaver.set(false);
    expect(trackStepM(get(batterySaver))).toBe(15);
    expect(liveIntervalMs(get(batterySaver))).toBe(10_000);
    expect(trackStepM(true)).toBe(40);
    expect(liveIntervalMs(true)).toBe(30_000);
  });
});

describe('drainPerHour', () => {
  it('is the battery used per hour between two readings, once there is half an hour to go on', () => {
    expect(drainPerHour({ level: 0.9, at: 0 }, { level: 0.86, at: 3600_000 })).toBe(4);
    expect(drainPerHour({ level: 0.9, at: 0 }, { level: 0.89, at: 10 * 60_000 })).toBeNull();
  });
  it('is null while charging pushes the level up', () => {
    expect(drainPerHour({ level: 0.5, at: 0 }, { level: 0.7, at: 3600_000 })).toBeNull();
  });
});
