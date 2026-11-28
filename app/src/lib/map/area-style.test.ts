import { describe, it, expect } from 'vitest';
// MapLibre's own expression engine and validator. Evaluating the expressions
// with the renderer's code proves what a wash draws at a zoom and state; a
// shape check would only prove what the array looks like.
import {
  createPropertyExpression,
  featureFilter,
  latest,
  validateStyleMin,
  type StyleSpecification,
  type StylePropertySpecification
} from '@maplibre/maplibre-gl-style-spec';
import {
  AREA_SOURCE,
  AREA_WASH_MAX_ZOOM,
  areaFillPaint,
  areaLinePaint,
  areaLabelLayout,
  areaLabelPaint,
  washFilter,
  areaBounds
} from './area-style';

const COLORS = { 'table-mountain': '#9c5b3c', 'peninsula--hout-bay': '#2f7fa8' };

type Spec = Record<string, StylePropertySpecification>;
const paintSpec = (group: string, prop: string) =>
  (latest as unknown as Record<string, Spec>)[group][prop];

/** Evaluates one paint value the way MapLibre would, for one feature at one zoom and state. */
function evaluate(
  value: unknown,
  group: string,
  prop: string,
  zoom: number,
  areaId: string,
  state: Record<string, unknown> = {}
): unknown {
  const parsed = createPropertyExpression(value, `layers[0].paint.${prop}`, paintSpec(group, prop));
  if (parsed.result !== 'success') {
    throw new Error(parsed.value.map((e) => e.message).join('; '));
  }
  const feature = { type: 'Polygon', properties: { areaId }, geometry: [] } as never;
  return parsed.value.evaluate({ zoom }, feature, state);
}

const fill = areaFillPaint(COLORS);
const line = areaLinePaint(COLORS);
const label = areaLabelPaint();

describe('washFilter', () => {
  const matches = (ids: string[], areaId: string) =>
    featureFilter(washFilter(ids), 'layers[0].filter').filter({ zoom: 10 }, {
      type: 'Polygon',
      properties: { areaId }
    } as never);

  it('matches only the ids it is given', () => {
    expect(matches(['a', 'b'], 'a')).toBe(true);
    expect(matches(['a', 'b'], 'b')).toBe(true);
    expect(matches(['a', 'b'], 'c')).toBe(false);
  });

  it('matches nothing when there is nothing to wash', () => {
    expect(matches([], 'a')).toBe(false);
  });
});

describe('area fill', () => {
  const opacity = (zoom: number, hovered: boolean) =>
    evaluate(fill['fill-opacity'], 'paint_fill', 'fill-opacity', zoom, 'table-mountain', {
      hovered
    });

  it('is 0.45 when hovered and 0.22 otherwise, at z10', () => {
    expect(opacity(10, true)).toBeCloseTo(0.45, 6);
    expect(opacity(10, false)).toBeCloseTo(0.22, 6);
  });

  it('holds full strength until z11.5', () => {
    expect(opacity(11.5, false)).toBeCloseTo(0.22, 6);
  });

  it('is gone at AREA_WASH_MAX_ZOOM, hovered or not', () => {
    expect(AREA_WASH_MAX_ZOOM).toBe(12);
    expect(opacity(AREA_WASH_MAX_ZOOM, false)).toBe(0);
    expect(opacity(AREA_WASH_MAX_ZOOM, true)).toBe(0);
    expect(opacity(14, true)).toBe(0);
  });

  it("colours each area in its own colour", () => {
    const color = (id: string) =>
      String(evaluate(fill['fill-color'], 'paint_fill', 'fill-color', 10, id));
    // Color objects stringify as rgba(); compare against the hex's channels.
    expect(color('table-mountain')).toBe('rgba(156,91,60,1)');
    expect(color('peninsula--hout-bay')).toBe('rgba(47,127,168,1)');
  });

  it('still builds a valid colour with no colours known yet', () => {
    // The page passes {} until areas.json lands; ['match'] with no pairs is invalid.
    const empty = areaFillPaint({});
    expect(() =>
      evaluate(empty['fill-color'], 'paint_fill', 'fill-color', 10, 'x')
    ).not.toThrow();
  });
});

describe('area line', () => {
  const width = (hovered: boolean) =>
    evaluate(line['line-width'], 'paint_line', 'line-width', 10, 'table-mountain', {
      hovered
    });
  const opacity = (zoom: number) =>
    evaluate(line['line-opacity'], 'paint_line', 'line-opacity', zoom, 'table-mountain');

  it('is 0.8 px, rising to 1.8 px when hovered', () => {
    expect(width(false)).toBeCloseTo(0.8, 6);
    expect(width(true)).toBeCloseTo(1.8, 6);
  });

  it('fades out between z11.5 and AREA_WASH_MAX_ZOOM', () => {
    expect(opacity(11.5)).toBeGreaterThan(0);
    expect(opacity(AREA_WASH_MAX_ZOOM)).toBe(0);
  });
});

describe('area label', () => {
  const opacity = (zoom: number) =>
    evaluate(label['text-opacity'], 'paint_symbol', 'text-opacity', zoom, 'table-mountain');

  it('has a 2.6 px #fffdf8 halo', () => {
    expect(label['text-halo-width']).toBe(2.6);
    expect(label['text-halo-color']).toBe('#fffdf8');
  });

  it('fades out between z11.5 and AREA_WASH_MAX_ZOOM', () => {
    expect(opacity(11.5)).toBe(1);
    expect(opacity(AREA_WASH_MAX_ZOOM)).toBe(0);
  });

  it('only asks for a font the app ships, or no label would draw', () => {
    // Glyphs are self-hosted (style.ts) and only Open Sans Regular is in
    // static/fonts; a stack that is not there 404s and the layer draws nothing.
    expect(areaLabelLayout()['text-font']).toEqual(['Open Sans Regular']);
  });
});

describe('accepted by the real MapLibre style validator', () => {
  it('validates all three layers', () => {
    const style = {
      version: 8,
      glyphs: 'https://example.invalid/{fontstack}/{range}.pbf',
      sources: { [AREA_SOURCE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
      layers: [
        { id: 'f', type: 'fill', source: AREA_SOURCE, filter: washFilter(['a']), paint: fill },
        { id: 'l', type: 'line', source: AREA_SOURCE, filter: washFilter(['a']), paint: line },
        {
          id: 's',
          type: 'symbol',
          source: AREA_SOURCE,
          filter: washFilter(['a']),
          layout: areaLabelLayout(),
          paint: label
        }
      ]
    } as unknown as StyleSpecification;
    expect(validateStyleMin(style).map((e) => e.message)).toEqual([]);
  });
});

describe('areaBounds', () => {
  it("frames the shape's outer ring", () => {
    const ring = [
      [18.4, -33.9],
      [18.5, -33.95],
      [18.45, -34.0],
      [18.4, -33.9]
    ];
    expect(areaBounds({ type: 'Polygon', coordinates: [ring] })).toEqual([
      [18.4, -34.0],
      [18.5, -33.9]
    ]);
  });

  it('returns null for a shape with no points', () => {
    expect(areaBounds({ type: 'Polygon', coordinates: [] })).toBeNull();
  });
});

describe('area label placement', () => {
  it('draws every name even where a higher symbol layer would collide', () => {
    // Placed after peak and place labels (layer order), so without this the
    // basemap's names hide the area's. Measured: two of five top-level names
    // vanished at the opening zoom.
    expect(areaLabelLayout()['text-allow-overlap']).toBe(true);
  });
});

describe('area label names', () => {
  const NAMES = { 'table-mountain': 'Table Mountain', 'peninsula--hout-bay': 'Hout Bay' };
  const layoutSpec = (prop: string) => (latest as unknown as Record<string, Spec>).layout_symbol[prop];
  const name = (names: Record<string, string>, areaId: string) => {
    const parsed = createPropertyExpression(
      areaLabelLayout(names)['text-field'],
      'layers[0].layout.text-field',
      layoutSpec('text-field')
    );
    if (parsed.result !== 'success') throw new Error(parsed.value.map((e) => e.message).join('; '));
    const feature = { type: 'Polygon', properties: { areaId }, geometry: [] } as never;
    return String(parsed.value.evaluate({ zoom: 10 }, feature, {}));
  };

  it("labels each area with the name it is given", () => {
    expect(name(NAMES, 'table-mountain')).toBe('Table Mountain');
    expect(name(NAMES, 'peninsula--hout-bay')).toBe('Hout Bay');
  });

  it('labels an area with no name as nothing, not its id', () => {
    expect(name(NAMES, 'peninsula--silvermine')).toBe('');
  });

  it('is valid and draws nothing before any names are known', () => {
    expect(name({}, 'table-mountain')).toBe('');
  });
});
