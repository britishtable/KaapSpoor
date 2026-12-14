import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get, writable } from 'svelte/store';
import {
  COMPASS_WAIT_MS, SAVER_EMIT_MS, TRAVEL_HOLD_MS, compassHeading, courseFromFixes, facing, smoothAngle, startFacing, toTrue
} from './heading';
import type { Fix } from './source';

const LAT = 1 / 110_900;
const LON = 1 / 92_800;
const fixAt = (east: number, north: number, at = Date.now()): Fix => ({ lon: 19.4 + east * LON, lat: -33.5 + north * LAT, accuracy: 5, at });

function orient(alpha: number | null, absolute = true) {
  const e = new Event('deviceorientationabsolute');
  Object.assign(e, { alpha, absolute });
  window.dispatchEvent(e);
}

describe('heading maths', () => {
  it('turns the orientation alpha (counter-clockwise) into a compass heading, for the screen as held', () => {
    expect(compassHeading(0, 0)).toBe(0);
    expect(compassHeading(90, 0)).toBe(270);
    expect(compassHeading(90, 90)).toBe(0);
  });

  it('applies a westerly declination to give true north', () => {
    expect(toTrue(25, -25)).toBe(0);
    expect(toTrue(10, -25)).toBe(345);
  });

  it('smooths across north the short way round', () => {
    const s = smoothAngle(350, 10, 300);
    expect(s < 20 || s > 340).toBe(true);
    expect(s).not.toBe(350);
    expect(smoothAngle(null, 42, 0)).toBe(42);
  });

  it('takes a direction of travel only from fixes far enough apart', () => {
    expect(courseFromFixes(fixAt(0, 0), fixAt(10, 0))).toBeNull();
    expect(courseFromFixes(fixAt(0, 0), fixAt(20, 0))).toBeCloseTo(90, 0);
  });

  it('takes no direction from fixes closer than their own uncertainty: GPS wander is not walking', () => {
    const rough = (east: number): Fix => ({ ...fixAt(east, 0), accuracy: 25 });
    expect(courseFromFixes(rough(0), rough(30))).toBeNull();
    expect(courseFromFixes(rough(0), rough(60))).toBeCloseTo(90, 0);
  });
});

describe('startFacing', () => {
  let stop: (() => void) | null = null;
  const fixes = writable<Fix | null>(null);
  const setVisibility = (v: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    fixes.set(null);
    setVisibility('visible');
  });
  afterEach(() => {
    stop?.();
    stop = null;
    vi.useRealTimers();
  });

  it('follows the compass, in degrees true', () => {
    stop = startFacing({ declination: -25, fixes });
    orient(90);
    expect(get(facing)).toEqual({ deg: toTrue(270, -25), source: 'compass' });
  });

  it('passes the compass on at most ten times a second: each one redraws the map', () => {
    stop = startFacing({ declination: 0, fixes });
    orient(0);
    vi.advanceTimersByTime(10);
    orient(90);
    expect(get(facing)?.deg).toBe(0);
    vi.advanceTimersByTime(150);
    orient(90);
    expect(get(facing)?.deg).not.toBe(0);
  });

  it('lets a compass go once it stops reporting, rather than freeze', () => {
    stop = startFacing({ declination: 0, fixes });
    orient(90);
    expect(get(facing)?.source).toBe('compass');
    vi.advanceTimersByTime(COMPASS_WAIT_MS + 10);
    expect(get(facing)).toBeNull();
  });

  it('in battery saver, passes the compass on at most twice a second', () => {
    stop = startFacing({ declination: 0, fixes, emitMs: SAVER_EMIT_MS });
    orient(0);
    vi.advanceTimersByTime(300);
    orient(90);
    expect(get(facing)?.deg).toBe(0);
    vi.advanceTimersByTime(250);
    orient(90);
    expect(get(facing)?.deg).not.toBe(0);
  });

  it('ignores a reading that is not absolute', () => {
    stop = startFacing({ declination: -25, fixes });
    orient(90, false);
    expect(get(facing)).toBeNull();
  });

  it('without a compass, uses the direction of travel, and lets it go when the hiker stops', () => {
    stop = startFacing({ declination: -25, fixes });
    vi.advanceTimersByTime(COMPASS_WAIT_MS + 10);
    fixes.set(fixAt(0, 0));
    fixes.set(fixAt(20, 0));
    const f = get(facing);
    expect(f?.source).toBe('travel');
    expect(f?.deg).toBeCloseTo(90, 0);
    vi.advanceTimersByTime(TRAVEL_HOLD_MS + 10);
    expect(get(facing)).toBeNull();
  });

  it('stops listening while the app is hidden', () => {
    stop = startFacing({ declination: 0, fixes });
    setVisibility('hidden');
    orient(90);
    expect(get(facing)).toBeNull();
    setVisibility('visible');
    orient(90);
    expect(get(facing)?.source).toBe('compass');
  });

  it('stopping removes everything and forgets the direction', () => {
    stop = startFacing({ declination: 0, fixes });
    orient(90);
    stop();
    stop = null;
    expect(get(facing)).toBeNull();
    orient(180);
    expect(get(facing)).toBeNull();
  });
});
