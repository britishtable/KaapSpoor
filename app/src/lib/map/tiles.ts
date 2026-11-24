import { base } from '$app/paths';
import { PMTiles, Protocol } from 'pmtiles';
import { NATIVE } from '$lib/native/flag';
import { WholeFileSource } from '$lib/native/tile-source';
import { TILE_ARCHIVES, tileArchiveUrl } from './style';

// Module-level and shared: the 8.7 MB of archives load once per app run, however
// many maps are mounted. Only the sources are shared. PMTiles caches its header
// promise and never evicts a rejected one, so a PMTiles kept for the whole run
// would stay failed after one bad first load; each protocol makes its own, and
// the source retries the load. Built lazily so the web bundle drops it.
let sources: WholeFileSource[] | undefined;

function nativeSources(): WholeFileSource[] {
  sources ??= TILE_ARCHIVES.map((name) => new WholeFileSource(tileArchiveUrl(name, base)));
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
