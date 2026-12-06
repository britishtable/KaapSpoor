import { writable } from 'svelte/store';
import { pointReadout } from './guidance';
import type { Fix } from '$lib/position/source';

/**
 * Checked 2026-12-06 against the Western Cape Government's "Know who you can call in an
 * emergency" page: Wilderness Search and Rescue, and 112 from any cell phone.
 */
export const RESCUE = [
  { name: 'Wilderness Search and Rescue (Western Cape)', number: '021 937 0300' },
  { name: 'Emergency, from any cell phone', number: '112' }
];

function dms(v: number, pos: string, neg: string): string {
  const a = Math.abs(v);
  const d = Math.floor(a);
  const mFloat = (a - d) * 60;
  const m = Math.floor(mFloat);
  const s = (mFloat - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}'${s.toFixed(1).padStart(4, '0')}"${v < 0 ? neg : pos}`;
}

/** A position as it is read out over a phone: 33°29'45.6"S 19°23'05.5"E. */
export function toDMS(lat: number, lon: number): string {
  return `${dms(lat, 'N', 'S')} ${dms(lon, 'E', 'W')}`;
}

type Place = { name: string; lon: number; lat: number; note?: string };

/** The closest place to a position, with distance and bearing from it. */
export function nearest<T extends Place>(places: T[], from: { lon: number; lat: number }) {
  let best: (T & { metres: number; distance: string; bearing: string }) | null = null;
  for (const p of places) {
    const r = pointReadout(from, p);
    if (!best || r.metres < best.metres) best = { ...p, metres: r.metres, distance: r.distance, bearing: r.bearing };
  }
  return best;
}

/** An sms: link with the position, so it can go out with one bar of signal and no data. */
export function smsHref(fix: Fix, near: string | null): string {
  const t = new Date(fix.at);
  const hhmm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  const lat = fix.lat.toFixed(5);
  const lon = fix.lon.toFixed(5);
  const body = [
    `My location (KaapSpoor): ${lat}, ${lon} (±${Math.round(fix.accuracy)} m) at ${hhmm}.`,
    toDMS(fix.lat, fix.lon) + '.',
    near ? `Near ${near.replace(/ \(.*\)$/, '')}.` : '',
    `https://maps.google.com/?q=${lat},${lon}`
  ].filter(Boolean).join(' ');
  return `sms:?body=${encodeURIComponent(body)}`;
}

/** Whether the emergency sheet is up: the menu opens it, the sheet closes it. */
export const emergencyOpen = writable(false);
