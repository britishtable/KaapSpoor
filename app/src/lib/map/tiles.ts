import { base } from '$app/paths';
import { PMTiles, Protocol } from 'pmtiles';
import { NATIVE } from '$lib/native/flag';
import { WholeFileSource } from '$lib/native/tile-source';
import { TILE_ARCHIVES, tileArchiveUrl } from './style';

// Module-level and shared: the 8.7 MB of archives load once per app run, however
// many maps are mounted. Built lazily so the web bundle (NATIVE false) drops it.
let archives: PMTiles[] | undefined;

function nativeArchives(): PMTiles[] {
  archives ??= TILE_ARCHIVES.map((name) => new PMTiles(new WholeFileSource(tileArchiveUrl(name, base))));
  return archives;
}

/**
 * The pmtiles:// protocol for a map. On the web it is the plain Protocol. In
 * the Android app the three bundled archives are registered up front under the
 * same keys the style's URLs derive, so Protocol never makes a ranged
 * FetchSource of its own.
 */
export function createTileProtocol(): Protocol {
  const protocol = new Protocol();
  if (NATIVE) for (const archive of nativeArchives()) protocol.add(archive);
  return protocol;
}
