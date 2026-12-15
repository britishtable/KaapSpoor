import { writable } from 'svelte/store';

/**
 * A place the map has been asked to show: the search's pick of a described place. MapView goes
 * there and opens the place's card once the map for that region is up, then clears the request.
 */
export interface PlaceRequest {
  name: string;
  kind: string;
  lon: number;
  lat: number;
  regionId: string;
}

export const placeRequest = writable<PlaceRequest | null>(null);
