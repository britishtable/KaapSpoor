import { derived, writable, type Readable } from 'svelte/store';
import type { PackFs } from './packs';
import { parseManifest, tileFileUrl, type TileManifest, type TileRegion } from './tile-manifest';
import { registerArchive, unregisterArchive } from './tiles';

/**
 * A region's map, kept on the phone by the hiker's choice.
 *
 * The app carries no maps: it reads each region's four archives from the site. A downloaded
 * region is those four files in the app's own storage, registered under the same addresses,
 * so the map reads the phone's copy and works with no signal. Nothing here downloads by
 * itself. A region is on the phone only when all four files are whole and the finishing note
 * (pack.json, written last) is there, so a download that died never looks ready.
 */
export type RegionPackStatus = 'unknown' | 'absent' | 'downloading' | 'ready' | 'error';

export interface RegionPackState {
  status: RegionPackStatus;
  /** 0 to 1, by bytes across the region's files. */
  progress: number;
  /** The version on the phone, when there is one. */
  version?: string;
  /** Bytes on the phone, when there is a copy. */
  bytes?: number;
  /** The site's version, when it differs from the phone's. */
  updateTo?: string;
  error?: string;
}

const store = writable<Record<string, RegionPackState>>({});
export const regionPacks: Readable<Record<string, RegionPackState>> = { subscribe: store.subscribe };

/** Space the downloaded regions take on the phone. */
export const usedBytes: Readable<number> = derived(store, (all) =>
  Object.values(all).reduce((n, s) => n + (s.version ? (s.bytes ?? 0) : 0), 0)
);

let fs: PackFs | null = null;
let bundled: TileManifest = { regions: [] };
let site: TileManifest | null = null;
let fetchSite: (() => Promise<unknown>) | null = null;
const busy = new Set<string>();

const dirOf = (id: string) => `packs/map-${id}`;
const fileOf = (dir: string, name: string) => `${dir}/${name}.pmtiles`;
const noteOf = (dir: string) => `${dir}/pack.json`;

let current: Record<string, RegionPackState> = {};
store.subscribe((all) => (current = all));
const set = (id: string, s: RegionPackState) => store.update((all) => ({ ...all, [id]: s }));

/**
 * The app's file access and its built-in manifest, given at start-up (Android only: the
 * website has no downloads). `site` fetches the site's manifest; it may fail.
 */
export function configureRegionPacks(f: PackFs, builtIn: TileManifest, siteManifest?: () => Promise<unknown>): void {
  fs = f;
  bundled = builtIn;
  site = null;
  fetchSite = siteManifest ?? null;
  offered.set(manifest().regions);
  on.set(true);
}

export const regionPacksAvailable = () => fs !== null;

const on = writable(false);
/** True once the app has given this its file access: the website never does, and shows no downloads. */
export const regionPacksOn: Readable<boolean> = { subscribe: on.subscribe };

/** What there is to download: the site's list once fetched, else the copy inside the app. */
export const manifest = (): TileManifest => site ?? bundled;

const offered = writable<TileRegion[]>([]);
/** The same, for a screen to follow: it changes when the site's list arrives. */
export const offeredRegions: Readable<TileRegion[]> = { subscribe: offered.subscribe };

const regionOf = (id: string): TileRegion | undefined => manifest().regions.find((r) => r.id === id);

function withUpdate(id: string, s: RegionPackState): RegionPackState {
  const { updateTo: _old, ...rest } = s;
  const latest = regionOf(id)?.version;
  return s.version && latest && latest !== s.version ? { ...rest, updateTo: latest } : rest;
}

/** Takes the site's manifest if `value` is one; marks downloaded regions it has a newer map for. */
export function useSiteManifest(value: unknown): void {
  const parsed = parseManifest(value);
  if (!parsed) return;
  site = parsed;
  offered.set(parsed.regions);
  store.update((all) => Object.fromEntries(Object.entries(all).map(([id, s]) => [id, withUpdate(id, s)])));
}

/** Asks the site for its manifest. Quietly does nothing with no signal. */
export async function refreshManifest(): Promise<void> {
  if (!fetchSite) return;
  try {
    useSiteManifest(await fetchSite());
  } catch {
    /* no signal: the built-in list stands */
  }
}

function serve(id: string, region: TileRegion, uris: string[]): void {
  region.files.forEach((f, i) => registerArchive(tileFileUrl(f.name, id), fs!.toUrl(uris[i])));
}

/** What is whole on the phone for a region: its note and the four files' URIs, else null. */
async function onPhone(id: string, region: TileRegion): Promise<{ version: string; bytes: number; uris: string[] } | null> {
  const dir = dirOf(id);
  const text = await fs!.readText(noteOf(dir));
  if (!text) return null;
  let note: { version?: unknown; bytes?: unknown };
  try {
    note = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof note.version !== 'string' || typeof note.bytes !== 'number') return null;
  const uris: string[] = [];
  for (const f of region.files) {
    const uri = await fs!.exists(fileOf(dir, f.name));
    if (!uri) return null;
    uris.push(uri);
  }
  return { version: note.version, bytes: note.bytes, uris };
}

/** Looks for a downloaded region and serves it if it is whole. Never downloads. */
export async function checkRegionPack(regionId: string): Promise<void> {
  const region = regionOf(regionId);
  if (!fs || !region || busy.has(regionId)) return;
  const found = await onPhone(regionId, region);
  if (!found) {
    set(regionId, { status: 'absent', progress: 0 });
    return;
  }
  serve(regionId, region, found.uris);
  set(regionId, withUpdate(regionId, { status: 'ready', progress: 1, version: found.version, bytes: found.bytes }));
}

/**
 * Downloads a region, or its newer map: only ever called from the hiker's own tap. The new
 * files go to a folder beside the old one and take its place only when all four are whole,
 * so a failure leaves whatever was there before, still served.
 */
export async function downloadRegionPack(regionId: string): Promise<void> {
  if (!fs || busy.has(regionId) || !regionOf(regionId)) return;
  busy.add(regionId);
  const before = current[regionId];
  const had = before?.version ? { version: before.version, bytes: before.bytes } : {};
  const dir = dirOf(regionId);
  const fresh = `${dir}.new`;
  try {
    set(regionId, { status: 'downloading', progress: 0, ...had });
    await refreshManifest();
    const region = regionOf(regionId);
    if (!region) throw new Error('This region is no longer offered');
    await fs.removeDir(fresh);
    let done = 0;
    for (const f of region.files) {
      const path = fileOf(fresh, f.name);
      await fs.download(tileFileUrl(f.name, regionId), path, (p) =>
        set(regionId, {
          status: 'downloading',
          progress: Math.max(0, Math.min(1, (done + Math.max(0, Math.min(1, p)) * f.bytes) / region.bytes)),
          ...had
        })
      );
      const got = await fs.size(path);
      if (got !== f.bytes) throw new Error(`The ${f.name} file came through incomplete (${got ?? 0} of ${f.bytes} bytes)`);
      done += f.bytes;
    }
    await fs.writeText(noteOf(fresh), JSON.stringify({ version: region.version, bytes: region.bytes }));
    // The swap: from here the old copy is gone, and the new one is whole.
    for (const f of region.files) unregisterIfServed(regionId, f.name, before);
    await fs.removeDir(dir);
    await fs.moveDir(fresh, dir);
    const found = await onPhone(regionId, region);
    if (!found) throw new Error('The downloaded map could not be read back');
    serve(regionId, region, found.uris);
    set(regionId, withUpdate(regionId, { status: 'ready', progress: 1, version: found.version, bytes: found.bytes }));
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await fs.removeDir(fresh).catch(() => {});
    // An update that failed leaves the old copy in use; a first download leaves nothing.
    set(
      regionId,
      before?.version && (await stillThere(regionId))
        ? withUpdate(regionId, { status: 'ready', progress: 1, version: before.version, bytes: before.bytes, error })
        : { status: 'error', progress: 0, error }
    );
  } finally {
    busy.delete(regionId);
  }
}

function unregisterIfServed(regionId: string, name: string, before: RegionPackState | undefined): void {
  if (before?.version) unregisterArchive(tileFileUrl(name, regionId));
}

async function stillThere(regionId: string): Promise<boolean> {
  const region = regionOf(regionId) ?? bundled.regions.find((r) => r.id === regionId);
  return !!region && (await onPhone(regionId, region)) !== null;
}

export async function deleteRegionPack(regionId: string): Promise<void> {
  if (!fs || busy.has(regionId)) return;
  const region = regionOf(regionId) ?? bundled.regions.find((r) => r.id === regionId);
  for (const f of region?.files ?? []) unregisterArchive(tileFileUrl(f.name, regionId));
  await fs.removeDir(dirOf(regionId));
  await fs.removeDir(`${dirOf(regionId)}.new`);
  set(regionId, { status: 'absent', progress: 0 });
}
