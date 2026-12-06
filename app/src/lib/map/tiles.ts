import { base } from '$app/paths';
import { PMTiles, Protocol } from 'pmtiles';
import { NATIVE } from '$lib/native/flag';
import { WholeFileSource } from '$lib/native/tile-source';
import { allTileArchiveUrls, tileArchiveUrl, TILE_ARCHIVES } from './style';
import { regionById } from './region';

// Every region's archives are registered, but a WholeFileSource fetches only on
// its first read, so only the region on screen is ever held in memory.
// Module-level and shared: the archives load once per app run, however
// many maps are mounted. Only the sources are shared. PMTiles caches its header
// promise and never evicts a rejected one, so a PMTiles kept for the whole run
// would stay failed after one bad first load; each protocol makes its own, and
// the source retries the load. Built lazily so the web bundle drops it.
let sources: WholeFileSource[] | undefined;

function nativeSources(): WholeFileSource[] {
  sources ??= allTileArchiveUrls(base).map((url) => new WholeFileSource(url));
  return sources;
}

/**
 * The pmtiles:// protocol for a map. On the web it is the plain Protocol. In
 * the Android app the three bundled archives are registered up front under the
 * same keys the style's URLs derive, so Protocol never makes a ranged
 * FetchSource of its own.
 */
export function createTileProtocol(): Protocol {
  const protocol = new Protocol();
  if (NATIVE) for (const source of nativeSources()) protocol.add(new PMTiles(source));
  return protocol;
}

/**
 * Frees a region's archives once the map has left it. Only the app holds them in
 * memory (the web reads ranges), and a later visit simply loads them again.
 */
export function releaseRegion(regionId: string): void {
  if (!sources) return;
  const region = regionById(regionId);
  const urls = new Set(TILE_ARCHIVES.map((name) => tileArchiveUrl(name, base, region)));
  for (const s of sources) if (urls.has(s.getKey())) s.evict();
}
