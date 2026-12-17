import { writable } from 'svelte/store';

/**
 * A saved track the map has been asked to show (My tracks' "Show on map"). MapView frames it,
 * switching region when the track lies in one, then clears the request.
 */
export const trackRequest = writable<{ id: string } | null>(null);
