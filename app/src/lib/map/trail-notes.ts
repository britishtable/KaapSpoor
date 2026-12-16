/**
 * Sourced notes on a region's named OpenStreetMap routes (data/trail-notes-<region>.json), written
 * only from the cited pages, read in full: the same rule as the landmark descriptions. A note is
 * keyed by its route's OSM relation, or by its way where the route is a named path.
 */
export interface TrailNote {
  osmRelation?: number;
  osmWay?: number;
  name: string;
  text: string;
  sources: { title: string; url: string }[];
}

type Id = number | string | undefined | null;

/**
 * A route's note, by its OSM relation or else its way; none for a line that is not an OSM route.
 * Relations and ways number separately, so a way never takes a relation's note of the same number.
 */
export function noteFor(list: TrailNote[], route: { osmRelation?: Id; osmWay?: Id }): TrailNote | null {
  if (route.osmRelation != null) return list.find((t) => t.osmRelation === Number(route.osmRelation)) ?? null;
  if (route.osmWay != null) return list.find((t) => t.osmWay === Number(route.osmWay)) ?? null;
  return null;
}
