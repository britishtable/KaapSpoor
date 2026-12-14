/**
 * Landmarks drawn as an icon for their kind: a white glyph on a disc in the kind's own colour,
 * so colour still groups kinds at a glance and the glyph says which is which.
 *
 * Images, not glyphs: the one map font (Open Sans Regular) has no symbols. They are drawn on a
 * canvas when the map first asks for one (its missing-image resolver), so a style swap needs nothing.
 */

export const ICON_PREFIX = 'lm-';

/** Each kind's colour (as the style's POI_KINDS has it) and its glyph, an SVG path in a 24 x 24 box. */
export const ICON_KINDS: Record<string, { colour: string; path: string }> = {
  hut: { colour: '#b5442c', path: 'M12 5.5 18.5 11v7h-4.5v-4h-4v4H5.5v-7z' },
  peak: { colour: '#5b4636', path: 'M12 6 19 18H5z' },
  water: { colour: '#1f78b4', path: 'M12 5s-5 6-5 9.2a5 5 0 0 0 10 0C17 11 12 5 12 5z' },
  pass: { colour: '#7a5a42', path: 'M4 8.5 12 14.5l8-6V18H4z' },
  viewpoint: {
    colour: '#2a7f62',
    path: 'M3.5 12c3-5 14-5 17 0-3 5-14 5-17 0zM12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z'
  },
  cave: { colour: '#444444', path: 'M5 18v-5a7 7 0 0 1 14 0v5h-4v-4a3 3 0 0 0-6 0v4z' },
  camp: { colour: '#8a6d00', path: 'M12 6 19 18h-5l-2-5-2 5H5z' },
  waterfall: { colour: '#1f78b4', path: 'M7 6h2v12H7zM11 6h2v12h-2zM15 6h2v12h-2z' },
  gate: { colour: '#6d6d6d', path: 'M6 7h2v11H6zM16 7h2v11h-2zM8 9h8v2H8zM8 13h8v2H8z' }
};

export function iconId(kind: string): string {
  return `${ICON_PREFIX}${kind}`;
}

/** The icon for a kind, drawn at `pixelRatio`, or null for a kind with none (or no canvas). */
export function drawIcon(kind: string, pixelRatio: number): ImageData | null {
  const icon = ICON_KINDS[kind];
  if (!icon || typeof document === 'undefined') return null;
  const size = 24 * pixelRatio;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof Path2D === 'undefined') return null;
  ctx.scale(pixelRatio, pixelRatio);
  ctx.beginPath();
  ctx.arc(12, 12, 10.6, 0, Math.PI * 2);
  ctx.fillStyle = icon.colour;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fill(new Path2D(icon.path), 'evenodd');
  return ctx.getImageData(0, 0, size, size);
}

type ImageHost = {
  hasImage(id: string): boolean;
  addImage(id: string, img: ImageData, o: { pixelRatio: number }): void;
};

/** The map's missing-image resolver: supplies landmark icons, and leaves every other image. */
export function onMissingImage(map: ImageHost, id: string, draw = drawIcon): void {
  if (!id.startsWith(ICON_PREFIX) || map.hasImage(id)) return;
  const img = draw(id.slice(ICON_PREFIX.length), 2);
  if (img) map.addImage(id, img, { pixelRatio: 2 });
}
