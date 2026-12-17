/**
 * Explore: the places something is written about (data/landmarks-<region>.json), as a list grouped
 * by kind. "Worth exploring" means "has a write-up", the one signal the app has that is not
 * somebody's taste (the purposes design, 2026-12-16).
 */
import { inRing } from '$lib/map/area-at';
import type { Landmark } from '$lib/map/landmarks';

/**
 * The kinds in list order: history first (the design), then the places people go out of their way
 * for, then the high points and ways through, then what is mostly a name on the ground.
 */
export const EXPLORE_KIND_ORDER = [
  'history', 'cave', 'waterfall', 'viewpoint', 'hut', 'shelter', 'camp', 'peak', 'pass', 'saddle',
  'kloof', 'river', 'stream', 'cliff', 'ridge', 'range', 'place', 'water', 'beacon', 'trailhead',
  'picnic', 'food', 'info', 'gate', 'toilets'
];

const PLURAL: Record<string, string> = {
  history: 'History', cave: 'Caves', waterfall: 'Waterfalls', viewpoint: 'Viewpoints', hut: 'Huts',
  shelter: 'Shelters', camp: 'Campsites', peak: 'Peaks', pass: 'Passes', saddle: 'Saddles', kloof: 'Kloofs',
  river: 'Rivers', stream: 'Streams', cliff: 'Cliffs', ridge: 'Ridges', range: 'Mountain ranges',
  place: 'Named places', water: 'Water', beacon: 'Trig beacons', trailhead: 'Trailheads', picnic: 'Picnic spots',
  food: 'Food and drink', info: 'Information boards', gate: 'Gates', toilets: 'Toilets'
};

/** A kind's name for a group of them: "Caves", "History"; "Other places" for one with none. */
export const kindPlural = (kind: string): string => PLURAL[kind] ?? 'Other places';

const rank = (kind: string) => {
  const i = EXPLORE_KIND_ORDER.indexOf(kind);
  return i < 0 ? EXPLORE_KIND_ORDER.length : i;
};

/** Metres between two points, near enough for ordering by distance. */
function metres(a: [number, number], b: { lon: number; lat: number }): number {
  const k = Math.PI / 180;
  const x = (b.lon - a[0]) * k * Math.cos(((a[1] + b.lat) / 2) * k);
  return Math.hypot(x, (b.lat - a[1]) * k) * 6371008.8;
}

export interface PlaceGroup {
  kind: string;
  label: string;
  places: Landmark[];
}

/** The places by kind, in EXPLORE_KIND_ORDER, nearest `centre` first within a kind, then by name. */
export function exploreGroups(places: Landmark[], centre: [number, number]): PlaceGroup[] {
  const byKind = new Map<string, Landmark[]>();
  for (const p of places) byKind.set(p.kind, [...(byKind.get(p.kind) ?? []), p]);
  return [...byKind.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([kind, list]) => ({
      kind,
      label: kindPlural(kind),
      places: list
        .map((p) => ({ p, d: metres(centre, p) }))
        .sort((a, b) => a.d - b.d || a.p.name.localeCompare(b.p.name))
        .map((x) => x.p)
    }));
}

/** The places inside any of the rings: what an entered area holds, when its things are not filed under it. */
export function placesInShape(places: Landmark[], rings: number[][][]): Landmark[] {
  return places.filter((p) => rings.some((r) => inRing([p.lon, p.lat], r)));
}

/** The middle of the rings' extent, or null for none. */
export function shapeCentre(rings: number[][][]): [number, number] | null {
  const pts = rings.flat();
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** A kind turned off, or back on: the kinds hidden, sorted, so the address is the same either way round. */
export function toggleKind(hidden: string[], kind: string): string[] {
  return (hidden.includes(kind) ? hidden.filter((k) => k !== kind) : [...hidden, kind]).sort();
}

// Short words a full stop follows without ending the sentence: "St. James", "c. 1890".
const ABBREVIATION = /(?:^|\s)(?:St|Mt|Dr|Mr|Mrs|No|c|ca|approx)\.$/;

/** The write-up's first sentence, for a list row: the rest is on the card. */
export function firstSentence(text: string): string {
  const t = text.trim();
  const end = /[.!?](?=\s+\S)/g;
  let m: RegExpExecArray | null;
  while ((m = end.exec(t))) {
    const head = t.slice(0, m.index + 1);
    if (!ABBREVIATION.test(head)) return head;
  }
  return t;
}

/** Every region's write-ups, read from the files the app ships; one that cannot be read is an empty list. */
export async function loadWriteUps(fetchFn: typeof fetch, base: string, regionIds: string[]): Promise<Record<string, Landmark[]>> {
  const lists = await Promise.all(
    regionIds.map(async (id) => {
      try {
        const res = await fetchFn(`${base}/data/landmarks-${id}.json`);
        return res.ok ? (((await res.json()).landmarks ?? []) as Landmark[]) : [];
      } catch {
        return [];
      }
    })
  );
  return Object.fromEntries(regionIds.map((id, i) => [id, lists[i]]));
}
