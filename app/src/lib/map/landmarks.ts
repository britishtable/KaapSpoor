/**
 * What a tapped landmark is, from data/landmarks-<region>.json: text written only from the
 * pages listed in its sources. A landmark with nothing published about it has no entry, and
 * its popup says so rather than inventing a description.
 */
export interface Landmark {
  name: string;
  kind: string;
  lon: number;
  lat: number;
  text: string;
  sources: { title: string; url: string }[];
}

/** Matches a tapped feature to an entry within this distance. */
const NEAR_M = 400;

function metres(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const k = Math.PI / 180;
  const x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k);
  const y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6371008.8;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The entry for a tapped feature: the same name within reach if there is one, else the
 * nearest entry within reach. OSM's names and the display names differ ("Waaihoekpiek" is
 * "Waaihoek Peak"), so position decides and the name only breaks ties.
 */
export function landmarkFor(
  list: Landmark[],
  f: { name?: string | null; lon: number; lat: number }
): Landmark | null {
  const near = list
    .map((l) => ({ l, d: metres(l, f) }))
    .filter((x) => x.d <= NEAR_M)
    .sort((a, b) => a.d - b.d);
  if (!near.length) return null;
  const named = f.name ? near.find((x) => norm(x.l.name) === norm(f.name!)) : undefined;
  return (named ?? near[0]).l;
}

const KIND: Record<string, string> = {
  peak: 'Peak', hut: 'Hut', pass: 'Pass', saddle: 'Saddle', cave: 'Cave', river: 'River',
  place: 'Place', cliff: 'Cliff', viewpoint: 'Viewpoint', water: 'Water', camp: 'Campsite', range: 'Mountain range'
};

export interface LandmarkPopup {
  title: string;
  sub: string;
  text: string | null;
  sources: { title: string; host: string; url: string }[];
}

/** The popup for a tapped feature, with or without a description. */
export function landmarkPopup(
  l: Landmark | null,
  f: { name?: string | null; ele?: string | number | null; kind?: string | null }
): LandmarkPopup {
  const ele = Number(f.ele);
  const kind = KIND[l?.kind ?? f.kind ?? ''] ?? 'Landmark';
  const sub = Number.isFinite(ele) && ele > 0 ? `${kind} · ${Math.round(ele).toLocaleString('en-US')} m` : kind;
  return {
    title: l?.name ?? f.name ?? kind,
    sub,
    text: l?.text ?? null,
    sources: (l?.sources ?? []).map((s) => ({ ...s, host: new URL(s.url).hostname.replace(/^www\./, '') }))
  };
}
