import { writable, type Readable } from 'svelte/store';
import { PACKS, packKey } from './imagery';
import { registerArchive, unregisterArchive } from './tiles';

/**
 * Offline satellite packs: downloaded only when the hiker asks, kept on the phone, and served
 * to the map through the tile protocol from there. Nothing here runs on its own.
 */
export interface PackFs {
  /** The file's URI if it is on the phone, else null. */
  exists(path: string): Promise<string | null>;
  /** Downloads `url` to `path`, reporting progress from 0 to 1; resolves to the file's URI. */
  download(url: string, path: string, onProgress: (fraction: number) => void): Promise<string>;
  remove(path: string): Promise<void>;
  /** A URL the WebView can fetch the file from. */
  toUrl(uri: string): string;
  /** The file's size in bytes, or null if it is not on the phone. */
  size(path: string): Promise<number | null>;
  /** A small text file's contents, or null if it is not on the phone. */
  readText(path: string): Promise<string | null>;
  writeText(path: string, text: string): Promise<void>;
  /** Removes a folder and all in it; no error if it is not there. */
  removeDir(path: string): Promise<void>;
  /** The names of what is directly inside a folder; none if it is not there. */
  listDir(path: string): Promise<string[]>;
  /** Renames a folder. `to` must not exist. */
  moveDir(from: string, to: string): Promise<void>;
}

export interface PackState {
  state: 'unknown' | 'absent' | 'downloading' | 'ready' | 'error';
  progress: number;
  error?: string;
}

const store = writable<Record<string, PackState>>({});
export const packs: Readable<Record<string, PackState>> = { subscribe: store.subscribe };

let fs: PackFs | null = null;
const pathOf = (regionId: string) => `packs/satellite-${regionId}.pmtiles`;
const set = (id: string, s: PackState) => store.update((all) => ({ ...all, [id]: s }));

/** The app's file access, given at start-up (Android only: the web has no packs). */
export function configurePacks(f: PackFs): void {
  fs = f;
}

export const packsAvailable = () => fs !== null;

/** Looks for a downloaded pack and serves it if present. Never downloads. */
export async function checkPack(regionId: string): Promise<void> {
  if (!fs || !PACKS[regionId]) return;
  const uri = await fs.exists(pathOf(regionId));
  if (uri) {
    registerArchive(packKey(regionId), fs.toUrl(uri));
    set(regionId, { state: 'ready', progress: 1 });
  } else {
    set(regionId, { state: 'absent', progress: 0 });
  }
}

/** Downloads a region's pack: only ever called from the hiker's own tap. */
export async function downloadPack(regionId: string): Promise<void> {
  const pack = PACKS[regionId];
  if (!fs || !pack) return;
  set(regionId, { state: 'downloading', progress: 0 });
  try {
    const uri = await fs.download(pack.url, pathOf(regionId), (p) =>
      set(regionId, { state: 'downloading', progress: Math.max(0, Math.min(1, p)) })
    );
    registerArchive(packKey(regionId), fs.toUrl(uri));
    set(regionId, { state: 'ready', progress: 1 });
  } catch (e) {
    set(regionId, { state: 'error', progress: 0, error: e instanceof Error ? e.message : String(e) });
  }
}

export async function deletePack(regionId: string): Promise<void> {
  if (!fs) return;
  unregisterArchive(packKey(regionId));
  await fs.remove(pathOf(regionId));
  set(regionId, { state: 'absent', progress: 0 });
}
