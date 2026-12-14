/**
 * Sourced notes on a region's named OpenStreetMap routes (data/trail-notes-<region>.json), written
 * only from the cited pages, read in full: the same rule as the landmark descriptions.
 */
export interface TrailNote {
  osmRelation: number;
  name: string;
  text: string;
  sources: { title: string; url: string }[];
}

/** A route's note, by its OSM relation; none for a line that is not an OSM route. */
export function noteFor(list: TrailNote[], relation: number | string | undefined | null): TrailNote | null {
  if (relation == null) return null;
  return list.find((t) => t.osmRelation === Number(relation)) ?? null;
}
