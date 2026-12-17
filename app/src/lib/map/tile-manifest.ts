import { REGIONS } from './region';

/**
 * The map files of each region, as scripts/tile-manifest.mjs writes them to
 * data/tile-regions.json. The app carries a copy and the site publishes one.
 */
export const TILE_FILE_NAMES = ['trails', 'contours', 'hillshade', 'terrain'] as const;
export type TileFileName = (typeof TILE_FILE_NAMES)[number];

export interface TileFile {
  name: TileFileName;
  bytes: number;
  sha256: string;
}
export interface TileRegion {
  id: string;
  bytes: number;
  version: string;
  files: TileFile[];
}
export interface TileManifest {
  regions: TileRegion[];
}

/** Where the app reads a region's map from when it is not on the phone, and downloads it from. */
export const TILE_HOST = 'https://spoorsny.app';
export const tileFileUrl = (name: string, regionId: string) => `${TILE_HOST}/tiles/${name}-${regionId}.pmtiles`;
export const TILE_MANIFEST_URL = `${TILE_HOST}/data/tile-regions.json`;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isSize = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function isRegion(v: unknown): v is TileRegion {
  if (!isRecord(v)) return false;
  if (typeof v.id !== 'string' || !REGIONS.some((r) => r.id === v.id)) return false;
  if (typeof v.version !== 'string' || v.version === '' || !isSize(v.bytes)) return false;
  if (!Array.isArray(v.files) || v.files.length !== TILE_FILE_NAMES.length) return false;
  return v.files.every(
    (f, i) => isRecord(f) && f.name === TILE_FILE_NAMES[i] && isSize(f.bytes) && typeof f.sha256 === 'string'
  );
}

/** The manifest if `value` is one, whole and about regions this app knows; else null. */
export function parseManifest(value: unknown): TileManifest | null {
  if (!isRecord(value) || !Array.isArray(value.regions)) return null;
  if (!value.regions.every(isRegion)) return null;
  const ids = value.regions.map((r) => r.id);
  if (new Set(ids).size !== ids.length) return null;
  return { regions: value.regions };
}
