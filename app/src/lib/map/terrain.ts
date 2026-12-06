import { writable } from 'svelte/store';

/** The 3D view. Not remembered: the app always opens flat, where reading the map is easiest. */
export const terrain3d = writable(false);

/** Height exaggeration: enough that the range reads as relief, not so much that slopes lie. */
export const TERRAIN_EXAGGERATION = 1.3;
export const TERRAIN_PITCH = 60;
