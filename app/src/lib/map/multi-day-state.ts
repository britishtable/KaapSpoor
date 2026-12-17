import { writable, type Readable } from 'svelte/store';
import type { MultiDayHike } from '$lib/data/multi-day';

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
