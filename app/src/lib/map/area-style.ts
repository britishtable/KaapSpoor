import type {
  ExpressionSpecification,
  FillLayerSpecification,
  FilterSpecification,
  LineLayerSpecification,
  SymbolLayerSpecification
} from 'maplibre-gl';
import type { Polygon } from 'geojson';

/**
 * The Mountain Meanders areas, drawn as colour washes on the opening map.
 * See docs/superpowers/specs/2026-11-28-area-map-design.md.
 *
 * One source holds all eleven shapes; which of them draw is a filter, exactly
 * as the route lines do it, so the layers exist from load and only change what
 * they match.
 */
export const AREA_SOURCE = 'areas';

/**
 * Past this zoom the washes stop helping: the reader has zoomed in by hand and
 * wants the routes themselves. Everything area-drawn fades out over the half
 * level below it.
 */
export const AREA_WASH_MAX_ZOOM = 12;
const FADE_FROM = AREA_WASH_MAX_ZOOM - 0.5;

const HOVERED: ExpressionSpecification = ['boolean', ['feature-state', 'hovered'], false];

/** Fallback for an area whose colour is not known yet: a quiet neutral, never missing. */
const FALLBACK_COLOR = '#7a6e62';

function colorExpression(colors: Record<string, string>): ExpressionSpecification | string {
  const pairs = Object.entries(colors).flat();
  // ['match'] needs at least one label/output pair, so no colours means a constant.
  if (pairs.length === 0) return FALLBACK_COLOR;
  return ['match', ['get', 'areaId'], ...pairs, FALLBACK_COLOR] as unknown as ExpressionSpecification;
}

/**
 * Each area's name, by id, as colours are. Names come from the page as a prop,
 * not from the shapes: the geojson carries only ids. No names yet, or an id
 * with none, is an empty label, which draws nothing; never the raw id.
 */
function nameExpression(names: Record<string, string>): ExpressionSpecification | string {
  const pairs = Object.entries(names).flat();
  if (pairs.length === 0) return '';
  return ['match', ['get', 'areaId'], ...pairs, ''] as unknown as ExpressionSpecification;
}

/**
 * Fades `value` to 0 between z11.5 and AREA_WASH_MAX_ZOOM. ["zoom"] may only be
 * the input of a top-level interpolate, so the feature-state branch goes inside
 * the stop, not around it.
 */
function fadeOut(value: ExpressionSpecification | number): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], FADE_FROM, value, AREA_WASH_MAX_ZOOM, 0];
}

/** Ids in the list draw; an empty list draws nothing. */
export function washFilter(ids: string[]): FilterSpecification {
  return ['in', ['get', 'areaId'], ['literal', ids]];
}

export function areaFillPaint(colors: Record<string, string>): NonNullable<FillLayerSpecification['paint']> {
  return {
    'fill-color': colorExpression(colors),
    'fill-opacity': fadeOut(['case', HOVERED, 0.45, 0.22]),
    // Antialiasing draws a hairline at the fill's own opacity along every edge,
    // which doubles up with area-line; the line is the edge.
    'fill-antialias': false
  };
}

export function areaLinePaint(colors: Record<string, string>): NonNullable<LineLayerSpecification['paint']> {
  return {
    'line-color': colorExpression(colors),
    'line-width': ['case', HOVERED, 1.8, 0.8],
    'line-opacity': fadeOut(0.9)
  };
}

/**
 * The area's name, set in its middle.
 *
 * The design asks for a Georgia-like bold serif, but glyphs are self-hosted
 * (style.ts) and only Open Sans Regular ships in static/fonts. A stack that is
 * not there 404s and the layer draws nothing at all, so this uses the one font
 * there is until a serif's glyphs are added.
 */
export function areaLabelLayout(
  names: Record<string, string> = {}
): NonNullable<SymbolLayerSpecification['layout']> {
  return {
    'text-field': nameExpression(names),
    'text-font': ['Open Sans Regular'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 9, 12, 12, 15],
    'text-max-width': 7,
    'text-letter-spacing': 0.02,
    // Always drawn. This layer sits below the route lines, so every symbol
    // layer above it (peak and place names, cluster counts) is placed first
    // and wins any collision; measured in the browser, that hid Table
    // Mountain's and Simon's Town's names behind peak and place labels at the
    // opening zoom. At the opening level the names ARE the map, so they draw
    // regardless, over the basemap's own labels if need be (the halo keeps
    // them legible).
    'text-allow-overlap': true
  };
}

export function areaLabelPaint(): NonNullable<SymbolLayerSpecification['paint']> {
  return {
    'text-color': '#2b241d',
    'text-halo-color': '#fffdf8',
    'text-halo-width': 2.6,
    'text-opacity': fadeOut(1)
  };
}

/** The box around an area's outer ring, as fitBounds takes it; null for an empty shape. */
export function areaBounds(geometry: Polygon): [[number, number], [number, number]] | null {
  const ring = geometry.coordinates[0];
  if (!ring || ring.length === 0) return null;
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < west) west = lon;
    if (lon > east) east = lon;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  return [[west, south], [east, north]];
}
