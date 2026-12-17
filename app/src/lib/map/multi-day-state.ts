import { writable, type Readable } from 'svelte/store';
import type { DayCollection, MultiDayHike } from '$lib/data/multi-day';

/**
 * The multi-day hike open in the route preview, and the day chosen in it. The preview sets it when
 * the hike's content has loaded and clears it as it goes; the map draws the days, nights and
 * waypoints from it, and frames a day when one is chosen. Never stored: it lives as long as the
 * preview does.
 */
export interface OpenHike {
  routeId: string;
  hike: MultiDayHike;
  /** The day chosen, or null for the whole hike. */
  day: number | null;
}

const state = writable<OpenHike | null>(null);
export const openHike: Readable<OpenHike | null> = { subscribe: state.subscribe };

export function showHike(routeId: string, hike: MultiDayHike): void {
  state.set({ routeId, hike, day: null });
}

/** Chooses a day of the open hike, or the whole hike with null; a day it does not have is no choice. */
export function chooseDay(day: number | null): void {
  state.update((s) => (s && (day === null || s.hike.dayList.some((d) => d.day === day)) ? { ...s, day } : s));
}

/** Closes the hike, but only if it is still the one open: a later preview's hike stays. */
export function closeHike(routeId?: string): void {
  state.update((s) => (s && routeId !== undefined && s.routeId !== routeId ? s : null));
}

/**
 * The region's day lines (multi-day-<region>.geojson, written for every region), read the first
 * time a hike opens or the purpose lists hikes there. Whole lines, not tile pieces: a day's card
 * measures and profiles all of it. Null until they land, and after a failure.
 */
const days = writable<{ id: string; data: DayCollection } | null>(null);
export const hikeDays: Readable<{ id: string; data: DayCollection } | null> = { subscribe: days.subscribe };
let asked: string | null = null;

export async function loadHikeDays(regionId: string, url: string, get: typeof fetch = fetch): Promise<void> {
  if (asked === regionId) return;
  asked = regionId;
  try {
    const res = await get(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    // A slow answer for a region since left must not replace the newer region's days.
    if (asked === regionId) days.set({ id: regionId, data });
  } catch {
    // The hike keeps its own line (drawnByDay is null); the next hike opened asks again.
    if (asked === regionId) asked = null;
  }
}

/** For tests: as if nothing had been read. */
export function forgetHikeDays(): void {
  asked = null;
  days.set(null);
}

/**
 * The selected hike drawn day by day: only once its region's day lines have landed and hold it.
 * Until then, and if they cannot be read, its own route line stays drawn.
 */
export function drawnByDay(
  open: Pick<OpenHike, 'routeId' | 'day'> | null,
  selectedId: string | null,
  loaded: { id: string; data: DayCollection } | null,
  regionId: string
): string | null {
  if (!open || open.routeId !== selectedId || loaded?.id !== regionId) return null;
  return loaded.data.features.some((f) => f.properties.routeId === open.routeId) ? open.routeId : null;
}
