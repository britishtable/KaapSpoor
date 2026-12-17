import { base } from '$app/paths';
import { openArchive } from '$lib/map/tiles';
import { tileArchiveUrl } from '$lib/map/style';
import type { Region } from '$lib/map/region';
import type { DemTile, TileReader } from './heights';

/**
 * Reads a region's terrain tiles straight from its archive, as pixels: the same archive the
 * map shades and tilts from. In the app that is the downloaded copy when there is one.
 */
export function terrainReader(region: Region): TileReader {
  const archive = openArchive(tileArchiveUrl('terrain', base, region));
  return async (z, x, y): Promise<DemTile | null> => {
    const tile = await archive.getZxy(z, x, y);
    if (!tile?.data) return null;
    // Exactly the stored colours: a height is spread across the three of them.
    const image = await createImageBitmap(new Blob([tile.data]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    image.close();
    return { size: canvas.width, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data };
  };
}
