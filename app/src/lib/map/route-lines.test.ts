import { describe, it, expect } from 'vitest';
import {
  ROUTE_LINE_SOURCE, routeLineFilter, routeLinePaint, lineBounds,
  activeSegmentFilter, routeLineActivePaint,
  ARROW_IMAGE, arrowImage, routeArrowLayout
} from './route-lines';
import { PIN_COLOR_DONE, PIN_COLOR_TODO } from './pins';
import { createPropertyExpression, latest, type StylePropertySpecification } from '@maplibre/maplibre-gl-style-spec';

describe('route lines', () => {
  it('matches nothing when nothing is selected', () => {
    // The unselected state is a filter, not an absent layer: the layers exist
    // from style load so nothing is added or removed at runtime.
    expect(routeLineFilter(null)).toEqual(['in', ['get', 'routeId'], ['literal', []]]);
  });

  it('matches exactly the selected route', () => {
    expect(routeLineFilter('a--b--c')).toEqual(['in', ['get', 'routeId'], ['literal', ['a--b--c']]]);
  });

  it('draws the line in the pin colours, because this IS the route', () => {
    const paint = routeLinePaint();
    expect(JSON.stringify(paint)).toContain(PIN_COLOR_DONE);
    expect(JSON.stringify(paint)).toContain(PIN_COLOR_TODO);
  });

  it('never draws a hairline', () => {
    const width = routeLinePaint()['line-width'] as unknown[];
    // ['interpolate', ['linear'], ['zoom'], z0, w0, ...] — the first width.
    expect(width[4]).toBeGreaterThanOrEqual(0.8);
  });

  it('bounds a LineString', () => {
    expect(lineBounds({ type: 'LineString', coordinates: [[18.4, -34.0], [18.5, -33.9]] }))
      .toEqual([[18.4, -34.0], [18.5, -33.9]]);
  });

  it('bounds a MultiLineString across all its parts', () => {
    expect(lineBounds({
      type: 'MultiLineString',
      coordinates: [[[18.4, -34.0], [18.45, -33.95]], [[18.3, -34.1], [18.5, -33.9]]]
    })).toEqual([[18.3, -34.1], [18.5, -33.9]]);
  });

  it('returns null for empty geometry rather than an inverted box', () => {
    expect(lineBounds({ type: 'LineString', coordinates: [] })).toBe(null);
  });

  it('names the source the map fills at runtime', () => {
    expect(ROUTE_LINE_SOURCE).toBe('route-lines');
  });
});

describe('activeSegmentFilter', () => {
  it('matches exactly the segments in the plan', () => {
    expect(activeSegmentFilter(['a', 'b'])).toEqual(
      ['in', ['get', 'segmentId'], ['literal', ['a', 'b']]]
    );
  });

  it('matches nothing for an empty plan, which is how "no selection" is said', () => {
    expect(activeSegmentFilter([])).toEqual(
      ['in', ['get', 'segmentId'], ['literal', []]]
    );
  });

  it('cannot light a line on another route, unlike the variant filter it replaces', () => {
    // The old filter had to pair routeId WITH a variant name, because variant
    // names repeated across entries — several routes had a "Right Hand" — and
    // matching the name alone lit a line on another mountain. A segment id is
    // qualified by its routeId, so one term is enough and cross-route
    // collisions are impossible by construction.
    const filter = activeSegmentFilter(['a--b--c/main/main']) as unknown[];
    expect(filter[1]).toEqual(['get', 'segmentId']);
    expect(JSON.stringify(filter)).not.toContain('routeId');
  });

  it('sits an unemphasised segment back, so the one being read stands out', () => {
    // Several lines at full strength on one mountain read as a tangle rather
    // than as choices.
    expect(routeLinePaint()['line-opacity']).toBeLessThan(
      routeLineActivePaint()['line-opacity'] as number
    );
  });
});

describe('direction', () => {
  it('places arrows along the line, turning with it', () => {
    const layout = routeArrowLayout();
    expect(layout['symbol-placement']).toBe('line');
    // Without map alignment the arrows keep screen orientation and point the
    // wrong way the moment the map rotates.
    expect(layout['icon-rotation-alignment']).toBe('map');
    expect(layout['icon-image']).toBe(ARROW_IMAGE);
  });

  it('carries no text, so it needs no fontstack', () => {
    // Only one glyph set ships (Open Sans Regular). An arrow is an image.
    expect(JSON.stringify(routeArrowLayout())).not.toContain('text-font');
    expect(JSON.stringify(routeArrowLayout())).not.toContain('text-field');
  });

  it('builds an arrow image the map can register', () => {
    const image = arrowImage();
    expect(image.width).toBeGreaterThan(0);
    expect(image.height).toBe(image.width);
    expect(image.data.length).toBe(image.width * image.height * 4);
  });

  it('draws a chevron pointing +y, not -y', () => {
    // A pixel-content check, not just a shape check: mirroring the image
    // (vertex at low y instead of high y) must fail this test. For each
    // row, count how many columns are lit -- the vertex row has the fewest
    // lit columns (the strokes haven't fanned out yet), and the rows near
    // the open tail have the most. If the chevron pointed the wrong way,
    // the narrowest row would sit in the low-y half instead.
    //
    // +y, not +x: measured in a real browser, MapLibre's zero-rotation
    // reference for icon-rotation-alignment: 'map' with symbol-placement:
    // 'line' is the icon's own +y axis, not +x -- confirmed on two routes
    // with near-orthogonal line segments, each rendering the old (+x
    // vertex) chevron rotated 90 degrees off the line's own bearing. See
    // the comment on arrowImage().
    const image = arrowImage();
    const litColumnsByRow = (img: ImageData): number[] => {
      const counts: number[] = [];
      for (let y = 0; y < img.height; y++) {
        let n = 0;
        for (let x = 0; x < img.width; x++) {
          if (img.data[(y * img.width + x) * 4 + 3] > 0) n++;
        }
        counts.push(n);
      }
      return counts;
    };
    const counts = litColumnsByRow(image);
    // Only rows the chevron actually touches -- the far side of the image
    // is deliberately blank (the strokes fan out from the vertex, they don't
    // reach across the whole height).
    const litRows = counts
      .map((n, y) => ({ y, n }))
      .filter(({ n }) => n > 0);
    expect(litRows.length).toBeGreaterThan(0);

    const vertex = litRows.reduce((min, r) => (r.n < min.n ? r : min));
    // The vertex row is in the high-y half of the image -- the leading
    // edge, since icon-rotation-alignment: 'map' rotates the image's own +y
    // axis to match the line's bearing.
    expect(vertex.y).toBeGreaterThanOrEqual(image.height / 2);

    // A row near the open tail (low y) has strictly more lit columns than
    // the vertex -- the strokes have visibly spread apart by then.
    const tailRow = litRows.reduce((min, r) => (r.y < min.y ? r : min));
    expect(tailRow.n).toBeGreaterThan(vertex.n);
  });
});

describe('a selected route says how it was placed', () => {
  // MapLibre's own answer for the dash on a feature, not the expression's shape.
  const dash = (paint: Record<string, unknown>, basis?: string) => {
    const spec = (latest as unknown as Record<string, Record<string, StylePropertySpecification>>).paint_line['line-dasharray'];
    const parsed = createPropertyExpression(paint['line-dasharray'], 'layers[0].paint.line-dasharray', spec);
    if (parsed.result !== 'success') throw new Error(JSON.stringify(parsed.value));
    const got = parsed.value.evaluate({ zoom: 14 }, { type: 2, properties: basis ? { basis } : {} } as never) as unknown as { from?: number[]; to?: number[] } | number[];
    return Array.isArray(got) ? got : (got.to ?? got.from);
  };
  it.each([['the line', routeLinePaint()], ['the chosen plan', routeLineActivePaint()]] as const)('%s is dashed where the route is approximate, and only there', (_, paint) => {
    const approx = dash(paint as never, 'approximate')!;
    expect(approx.length).toBe(2);
    expect(approx[1]).toBeGreaterThan(0);
    // Mapped, or a line from before basis was written: no gap.
    for (const basis of ['mapped', undefined]) expect(dash(paint as never, basis)![1] ?? 0).toBe(0);
  });
});
