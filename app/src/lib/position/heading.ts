/**
 * Which way the phone faces, for the cone on the position dot and the guide arrow.
 *
 * The compass (deviceorientationabsolute) works standing still. Without one, the direction of
 * travel between two fixes stands in, marked as such, and is let go once the hiker stops: a
 * direction that is quietly wrong is worse than none.
 */
import { writable, type Readable } from 'svelte/store';
import { bearingDeg } from '$lib/map/guidance';
import { haversineM } from '$lib/map/snap';
import type { Fix } from './source';

export type Facing = { deg: number; source: 'compass' | 'travel' } | null;

/** Smoothing time constant for the compass: steady without lagging a turn. */
export const COMPASS_TAU_MS = 300;
/** Fixes closer than this say nothing about the direction of travel. */
export const TRAVEL_MIN_M = 15;
/** A direction of travel holds this long after the hiker last moved. */
export const TRAVEL_HOLD_MS = 60_000;
/** No compass reading this long: the phone has none, or it is not reporting. */
export const COMPASS_WAIT_MS = 2000;
/** The compass reports many times a second; each new facing redraws the map. */
export const EMIT_MS = 100;
/** In battery saver the cone stays (that is when a long day needs it) but redraws less often. */
export const SAVER_EMIT_MS = 500;

const norm = (d: number) => ((d % 360) + 360) % 360;

/** Magnetic heading of the screen's top edge. Alpha turns counter-clockwise; the screen may be rotated. */
export function compassHeading(alpha: number, screenAngle: number): number {
  return norm(360 - alpha + screenAngle);
}

export function toTrue(magnetic: number, declination: number): number {
  return norm(magnetic + declination);
}

/** An exponential step toward `next` over `dtMs`, the short way round the circle. */
export function smoothAngle(prev: number | null, next: number, dtMs: number, tauMs = COMPASS_TAU_MS): number {
  if (prev === null) return norm(next);
  const k = 1 - Math.exp(-Math.max(0, dtMs) / tauMs);
  const diff = ((next - prev + 540) % 360) - 180;
  return norm(prev + diff * k);
}

/**
 * Degrees true from a to b, or null when they are too close to say: closer than `minM`, or than
 * the two fixes' own uncertainty, which a hiker standing still in a kloof wanders by.
 */
export function courseFromFixes(a: Fix, b: Fix, minM = TRAVEL_MIN_M): number | null {
  if (haversineM([a.lon, a.lat], [b.lon, b.lat]) < Math.max(minM, a.accuracy + b.accuracy)) return null;
  return bearingDeg(a, b);
}

const store = writable<Facing>(null);
export const facing: Readable<Facing> = { subscribe: store.subscribe };

/** Starts watching the compass and the fixes; returns the stop. */
export function startFacing(opts: { declination: number; fixes: Readable<Fix | null>; emitMs?: number }): () => void {
  const emitMs = opts.emitMs ?? EMIT_MS;
  let smoothed: number | null = null;
  let lastCompassAt = -Infinity;
  let lastEventAt = 0;
  let lastEmitAt = -Infinity;
  let anchor: Fix | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  // A compass that stops reporting is let go, not left showing its last angle.
  let staleTimer: ReturnType<typeof setTimeout> | null = null;
  const dropCompass = () => store.update((f) => (f?.source === 'compass' ? null : f));
  let listening = false;

  const onOrient = (e: Event) => {
    const { alpha, absolute } = e as DeviceOrientationEvent;
    if (absolute !== true || alpha == null || !Number.isFinite(alpha)) return;
    const now = Date.now();
    const angle = globalThis.screen?.orientation?.angle ?? 0;
    const deg = toTrue(compassHeading(alpha, angle), opts.declination);
    smoothed = smoothAngle(smoothed, deg, now - lastEventAt);
    lastEventAt = now;
    lastCompassAt = now;
    if (staleTimer) clearTimeout(staleTimer);
    staleTimer = setTimeout(dropCompass, COMPASS_WAIT_MS);
    if (now - lastEmitAt < emitMs) return;
    lastEmitAt = now;
    store.set({ deg: smoothed, source: 'compass' });
  };
  const listen = (on: boolean) => {
    if (on === listening) return;
    listening = on;
    if (on) window.addEventListener('deviceorientationabsolute', onOrient);
    else {
      window.removeEventListener('deviceorientationabsolute', onOrient);
      smoothed = null;
      lastEmitAt = -Infinity;
      if (staleTimer) clearTimeout(staleTimer);
      dropCompass();
    }
  };
  const onVisibility = () => listen(document.visibilityState !== 'hidden');

  const unsubscribe = opts.fixes.subscribe((fix) => {
    if (!fix) return;
    if (!anchor) {
      anchor = fix;
      return;
    }
    const deg = courseFromFixes(anchor, fix);
    if (deg === null) return;
    anchor = fix;
    if (Date.now() - lastCompassAt < COMPASS_WAIT_MS) return;
    store.set({ deg, source: 'travel' });
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = setTimeout(() => store.update((f) => (f?.source === 'travel' ? null : f)), TRAVEL_HOLD_MS);
  });

  document.addEventListener('visibilitychange', onVisibility);
  onVisibility();

  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisibility);
    listen(false);
    if (holdTimer) clearTimeout(holdTimer);
    store.set(null);
  };
}
