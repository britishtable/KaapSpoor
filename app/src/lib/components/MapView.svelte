<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { base } from '$app/paths';
  import {
    addProtocol,
    removeProtocol,
    setWorkerUrl,
    Map as MapLibreMap,
    Popup,
    GeolocateControl,
    NavigationControl,
    AttributionControl,
    type GeoJSONSource
  } from 'maplibre-gl';
  import { Protocol } from 'pmtiles';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import {
    buildStyle, SHIPPED_BASEMAP, pathNameFilter, NAMED_PATH_LAYER, type Basemap
  } from '$lib/map/style';
  import {
    ROUTE_LINE_SOURCE, routeLineFilter, activeSegmentFilter, lineBounds,
    ARROW_IMAGE, arrowImage
  } from '$lib/map/route-lines';
  import {
    AREA_SOURCE, AREA_WASH_MAX_ZOOM, washFilter, enteredFilter, areaEnteredFillPaint, areaEnteredLinePaint, areaFillPaint, areaLinePaint, areaLabelLayout, areaLabelPaint, areaBounds,
    trailFilter, trailLabelFilter, areaTrailPaint, areaTrailLabelLayout, areaTrailLabelPaint
  } from '$lib/map/area-style';
  import type { FeatureCollection, LineString, MultiLineString, Polygon } from 'geojson';
  import { routesToGeoJSON, boundsOf } from '$lib/map/geojson';
  import { pinsPaint, uncertaintyPaint, uncertaintyBounds } from '$lib/map/pins';
  import { summariseGrade } from '$lib/data/grade';
  import { selection, setHovered, setSelected } from '$lib/map/selection';
  import { journal } from '$lib/journal/store';
  import { SHIPPED_REGION } from '$lib/map/region';
  import type { RouteIndexEntry } from '$lib/data/types';

  // The area props all default to inert: no washes drawn, nothing hovered,
  // no fit, callbacks that do nothing. Until the page passes them the map
  // looks and behaves exactly as it did before areas existed.
  let {
    entries,
    openingEntries,
    pathVocabulary = [],
    basemap = SHIPPED_BASEMAP,
    washes = [],
    enteredArea = null,
    hoveredArea = null,
    areaColors = {},
    areaNames = {},
    fitArea = null,
    onareahover = () => {},
    onareaclick = () => {},
    onzoom = () => {},
    onblankclick = () => {},
    trailIds = [],
    trailColor = null,
    trailNames = {},
    liftedId = null,
    dotColor = null
  }: {
    entries: RouteIndexEntry[];
    /** What the opening view frames, and what a fit to no area returns to.
     *  Defaults to `entries`; the page passes every in-region route, because at
     *  the opening level `entries` (the pins) is empty. */
    openingEntries?: RouteIndexEntry[];
    pathVocabulary?: string[];
    basemap?: Basemap;
    /** Area ids to draw as washes. */
    washes?: string[];
    /** The area gone into, drawn as a faint tint with a dashed outline. */
    enteredArea?: string | null;
    /** Raised from outside (an AreaList row); paints the same state the pointer does. */
    hoveredArea?: string | null;
    areaColors?: Record<string, string>;
    /** Each area's label, by id. Empty until the page has areas.json. */
    areaNames?: Record<string, string>;
    /** Fit this area's shape once per nonce; a null id returns to the opening view. */
    fitArea?: { id: string | null; nonce: number } | null;
    onareahover?: (id: string | null, point: { x: number; y: number } | null) => void;
    onareaclick?: (id: string) => void;
    onzoom?: (z: number) => void;
    /** A click on the map that hit no wash, pin, cluster or trail. */
    onblankclick?: () => void;
    /** Inside an area: the routes whose drawn lines show, in trailColor. */
    trailIds?: string[];
    trailColor?: string | null;
    /** Each trail's name, by route id, for the lifted trail's label. */
    trailNames?: Record<string, string>;
    /** The trail drawn lifted, with its name: the page passes $selection.hoveredId. */
    liftedId?: string | null;
    /** Given, the pins draw as open dots ringed in this colour. */
    dotColor?: string | null;
  } = $props();

  let container: HTMLDivElement;
  let map: MapLibreMap | undefined;
  let loaded = $state(false);

  // The area shapes, once fetched. Null until then, and the fit effect waits
  // on it, so a fit asked for before the file lands still happens.
  let areaShapes = $state.raw<FeatureCollection<Polygon, { areaId: string; parent: string | null }> | null>(null);
  // The area under the pointer, which wins over the hoveredArea prop while it
  // is set: the thing the pointer is on is the thing that should light.
  let pointerArea = $state<string | null>(null);

  // The map is a standalone region (see region.ts), not a window onto a
  // continuous world -- style.ts's region-mask layer paints everything
  // outside SHIPPED_REGION as letterboxing, and without a camera constraint a
  // visitor could still pan clean off it into that masked space.
  //
  // The margin has to be well past a naive "small buffer": MapLibre's
  // maxBounds also raises the *minimum* zoom, to whatever level makes the
  // bounds box fill the viewport, and this region is portrait (0.24° wide by
  // 0.44° tall) while the map pane is landscape -- so the box's height, not
  // its width, decides that floor. A margin of ~0.05-0.15° measured well
  // above the real opening zoom (10.2-10.9 against an observed 9.92) because
  // it raised that floor past the zoom fitBounds actually wants, and the two
  // constraints fought each other. 0.3° was measured to sit below the floor
  // in the Playwright viewport (opening zoom unchanged at 9.924), leaving
  // fitBounds' own camera as the one that wins.
  const REGION_MAX_BOUNDS: [[number, number], [number, number]] = [
    [SHIPPED_REGION.bbox.west - 0.3, SHIPPED_REGION.bbox.south - 0.3],
    [SHIPPED_REGION.bbox.east + 0.3, SHIPPED_REGION.bbox.north + 0.3]
  ];

  onMount(() => {
    // maplibre-gl resolves its worker script relative to import.meta.url of
    // whichever bundle chunk it ends up in, which after a Vite build is a
    // hashed chunk URL, not the package's own dist/ directory — so the
    // worker (and its "./maplibre-gl-shared.mjs" relative import) 404 unless
    // both are copied into static/ and pointed at explicitly. Without this,
    // the map never fires its 'load' event and data-map-ready never flips.
    setWorkerUrl(`${base}/maplibre/maplibre-gl-worker.mjs`);

    // pmtiles:// URLs need their protocol registered before the style loads.
    const protocol = new Protocol();
    addProtocol('pmtiles', protocol.tile);

    map = new MapLibreMap({
      container,
      style: buildStyle(basemap, base),
      attributionControl: false, // added explicitly below so it is never dropped
      maxBounds: REGION_MAX_BOUNDS
    });

    // Test-only hook: WebGL pixels are not queryable from Playwright, and
    // maplibre-gl attaches the instance nowhere else reachable from the DOM,
    // so e2e specs that need to assert on real MapLibre state (feature-state
    // binding, rendered pin counts) read this property off the map container.
    // It is inert in production — nothing in the app reads it back.
    (container as HTMLDivElement & { __maplibreMap?: MapLibreMap }).__maplibreMap = map;

    map.addControl(new AttributionControl({ compact: true }));
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(
      new GeolocateControl({ trackUserLocation: true, showUserLocation: true }),
      'top-right'
    );

    const bounds = openingBounds();
    if (bounds) map.fitBounds(bounds, { padding: 48, animate: false });

    map.on('load', () => {
      if (!map) return;
      map.addSource('routes', {
        type: 'geojson',
        data: routesToGeoJSON(entries),
        // MapLibre parseInt()s string feature ids on GeoJSON sources, so our slug
        // ids become NaN and setFeatureState never matches. promoteId reads the id
        // from properties instead, which is what makes done/active styling work.
        promoteId: 'id',
        cluster: true,
        clusterRadius: 40,
        clusterMaxZoom: 13
      });

      // The circle gets its OWN source, deliberately not the clustered `routes`
      // one. Framing a selection on its uncertainty bounds lands the camera at
      // z11-12.2 (measured across viewports), below clusterMaxZoom 13, so the
      // selected point is inside a cluster and a filter against `routes` draws
      // nothing at all -- the feature the filter looks for does not exist at
      // that zoom. This was live and invisible until a browser check caught it.
      // An unclustered source of exactly one point cannot have that problem.
      map.addSource('selected-uncertainty', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      // Added first so it sits under every pin and cluster: a translucent disc
      // several kilometres across must never obscure the thing it describes.
      // It holds the SELECTED route alone (see the selection effect below),
      // because the 31 approximate routes share just 9 centroids and permanent
      // circles would be an overlapping soup. The reasoning is in pins.ts.
      map.addLayer({
        id: 'uncertainty',
        type: 'circle',
        source: 'selected-uncertainty',
        paint: uncertaintyPaint()
      });

      map.addLayer({
        id: 'pins-cluster',
        type: 'circle',
        source: 'routes',
        filter: ['has', 'point_count'],
        paint: {
          // Deliberately NOT the done-green (#4a6741, see the pins layer below):
          // a cluster says "several routes here", which is a different claim
          // from "you have done this one". Sharing a colour made green ambiguous.
          'circle-color': '#55606b',
          'circle-radius': 16,
          'circle-opacity': 0.85
        }
      });
      map.addLayer({
        id: 'pins-cluster-count',
        type: 'symbol',
        source: 'routes',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Open Sans Regular'], 'text-size': 12 },
        paint: { 'text-color': '#fff' }
      });
      map.addLayer({
        id: 'pins',
        type: 'circle',
        source: 'routes',
        filter: ['!', ['has', 'point_count']],
        paint: pinsPaint(dotColor)
      });

      // The area washes. Above the basemap, below every route line, pin and
      // cluster: a wash says "this part of the mountain", and must never sit
      // over the routes it groups. The route-line layers live in the base
      // style (style.ts), so they are the ceiling when present; the raster
      // basemap has none, and then the uncertainty circle, under every pin, is.
      map.addSource(AREA_SOURCE, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        // Slug ids again: without promoteId the hovered state never matches.
        promoteId: 'areaId'
      });
      const areaCeiling = map.getLayer('route-line-casing') ? 'route-line-casing' : 'uncertainty';
      const washesNow = washFilter(washes);
      map.addLayer(
        {
          id: 'area-fill',
          type: 'fill',
          source: AREA_SOURCE,
          // maxzoom as well as the opacity fade: a wash faded to 0 still
          // answers queries, so without it an invisible area took hovers and
          // clicks at z12+ (measured). Past maxzoom the layer is not there.
          maxzoom: AREA_WASH_MAX_ZOOM,
          filter: washesNow,
          paint: areaFillPaint(areaColors)
        },
        areaCeiling
      );
      map.addLayer(
        {
          id: 'area-line',
          type: 'line',
          source: AREA_SOURCE,
          maxzoom: AREA_WASH_MAX_ZOOM,
          filter: washesNow,
          paint: areaLinePaint(areaColors)
        },
        areaCeiling
      );
      map.addLayer(
        {
          id: 'area-label',
          type: 'symbol',
          source: AREA_SOURCE,
          maxzoom: AREA_WASH_MAX_ZOOM,
          filter: washesNow,
          layout: areaLabelLayout(areaNames),
          paint: areaLabelPaint()
        },
        areaCeiling
      );
      // The entered area: faint and dashed, under its trails, and with no
      // handlers, so it never answers the pointer the way a wash does.
      map.addLayer(
        { id: 'area-entered-fill', type: 'fill', source: AREA_SOURCE, filter: enteredFilter(enteredArea), paint: areaEnteredFillPaint(areaColors) },
        areaCeiling
      );
      map.addLayer(
        { id: 'area-entered-line', type: 'line', source: AREA_SOURCE, filter: enteredFilter(enteredArea), paint: areaEnteredLinePaint(areaColors) },
        areaCeiling
      );
      void loadAreas();

      // An area's trails. On the route-lines source, under every route-line*
      // layer, so a selected route's own line still draws over its area's.
      // The raster basemap has no route-lines source, and then no trails.
      if (map.getSource(ROUTE_LINE_SOURCE)) {
        map.addLayer(
          {
            id: 'area-trails',
            type: 'line',
            source: ROUTE_LINE_SOURCE,
            filter: trailFilter([]),
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: areaTrailPaint(trailColor)
          },
          'route-line-casing'
        );
        map.addLayer(
          {
            id: 'area-trail-label',
            type: 'symbol',
            source: ROUTE_LINE_SOURCE,
            filter: trailLabelFilter(null),
            layout: areaTrailLabelLayout(trailNames),
            paint: areaTrailLabelPaint()
          },
          'route-line-casing'
        );

        // As the pins do: hover is the selection store's hover, click selects.
        // mousemove rather than mouseenter, because trails touch and cross:
        // sliding from one onto another never leaves the layer, so mouseenter
        // would keep the first one lifted. Only a change reaches the store.
        map.on('mousemove', 'area-trails', (e) => {
          // The same guard the click has: a dot over a trail owns the pointer,
          // or hover lifts trail A while a click selects dot B over it.
          if (onDot(e.point)) return;
          const id = e.features?.[0]?.properties?.routeId;
          if (typeof id !== 'string') return;
          map!.getCanvas().style.cursor = 'pointer';
          if (id === pointerTrail) return;
          pointerTrail = id;
          setHovered(id);
        });
        map.on('mouseleave', 'area-trails', () => {
          map!.getCanvas().style.cursor = '';
          pointerTrail = null;
          setHovered(null);
        });
        map.on('click', 'area-trails', (e) => {
          // A dot over a trail owns its own click, or one tap selects twice.
          if (onDot(e.point)) return;
          const id = e.features?.[0]?.properties?.routeId;
          if (typeof id === 'string') setSelected(id);
        });
      }

      // The area names go on top of everything, the basemap's labels
      // included. Placed first, they win every collision: a peak or place
      // label that would sit on an area's name (Hout Bay's, Simon's Town's,
      // "Table Mountain (Maclear's beacon)") gives way instead of printing
      // over it. Measured as a jumble of two names in one spot before this.
      // Nothing route-shaped is drawn while they are: the washes fade out at
      // z12, which is where pins and lines begin to show.
      map.moveLayer('area-label');

      loaded = true;

      map.on('mousemove', 'area-fill', (e) => {
        const id = e.features?.[0]?.properties?.areaId;
        if (typeof id !== 'string') return;
        map!.getCanvas().style.cursor = 'pointer';
        pointerArea = id;
        onareahover(id, { x: e.point.x, y: e.point.y });
      });
      map.on('mouseleave', 'area-fill', () => {
        map!.getCanvas().style.cursor = '';
        dropPointerArea();
      });
      map.on('click', 'area-fill', (e) => {
        // A pin, cluster or trail drawn over the wash owns its own click; going into
        // the area as well would answer one tap twice.
        const onPin = map!.queryRenderedFeatures(e.point, {
          layers: map!.getLayer('area-trails') ? ['pins', 'pins-cluster', 'area-trails'] : ['pins', 'pins-cluster']
        });
        if (onPin.length > 0) return;
        const id = e.features?.[0]?.properties?.areaId;
        if (typeof id === 'string') onareaclick(id);
      });
      map.on('zoomend', () => {
        if (!map) return;
        const z = map.getZoom();
        // Past the washes' maxzoom the layer is gone, so no mouseleave will
        // ever come for the area the pointer was on: a wheel zoom from inside
        // a wash would leave it raised, and its card up, for good.
        if (z >= AREA_WASH_MAX_ZOOM) dropPointerArea();
        onzoom(z);
      });
      map.on('click', (e) => {
        const layers = ['area-fill', 'pins', 'pins-cluster', 'area-trails'].filter((l) => map!.getLayer(l));
        if (map!.queryRenderedFeatures(e.point, { layers }).length === 0) onblankclick();
      });

      map.on('click', 'pins-cluster', (e) => {
        // Use e.features rather than re-querying: a layer-scoped handler already
        // carries the hit features, and indexing a possibly-empty query result
        // would throw. tsconfig lacks noUncheckedIndexedAccess, so the type
        // checker cannot catch that — the guard has to be explicit.
        const f = e.features?.[0];
        if (!f) return;
        map!.easeTo({
          center: (f.geometry as GeoJSON.Point).coordinates as [number, number],
          zoom: map!.getZoom() + 2
        });
      });

      map.on('click', 'pins', (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const id = String(f.properties?.id);
        setSelected(id);

        // title/grade come from the Mountain Meanders crawl and are untrusted
        // text (titles already contain raw "&"; nothing currently has "<", but
        // that is a fact about today's data, not a guarantee for the next
        // re-crawl). Build the popup from DOM nodes instead of interpolating
        // into setHTML's innerHTML sink, so a future "<" cannot inject markup.
        const el = (tag: string, className?: string, text?: string) => {
          const node = document.createElement(tag);
          if (className) node.className = className;
          if (text !== undefined) node.textContent = text;
          return node;
        };

        const content = el('div', 'rp');

        // The head is set like a printed guide's route list: the grade in its
        // own column, then the name. The grade field trails long prose on most
        // routes (up to 145 characters), so only the level and stars come here.
        const head = el('div', 'rp-head');
        const { level, stars } = summariseGrade(f.properties?.grade ?? null);
        if (level) {
          const gradeCol = el('div', 'rp-grade');
          gradeCol.appendChild(el('span', 'rp-level', level));
          if (stars) {
            // The guide writes quality as asterisks. Set at the size this column
            // needs them, asterisks render as a row of faint dots -- they sit at
            // cap height and carry almost no ink. Drawn as the mark they mean
            // instead, which is legible at 10px and unmistakable.
            gradeCol.appendChild(el('span', 'rp-stars', '★'.repeat(stars.length)));
          }
          // Announced as one fact, or a screen reader reads "black star" per
          // glyph. role=img makes the label replace the contents entirely.
          gradeCol.setAttribute('role', 'img');
          gradeCol.setAttribute(
            'aria-label',
            stars
              ? `Grade ${level}, ${stars.length} ${stars.length === 1 ? 'star' : 'stars'}`
              : `Grade ${level}`
          );
          head.appendChild(gradeCol);
        }
        // Not a heading element: the popup is a transient annotation on the map,
        // not a section of the document, and an h3 here both pollutes the page
        // outline and collides with the preview panel's own heading for the
        // same route.
        head.appendChild(el('div', 'rp-title', f.properties?.title ?? ''));
        content.appendChild(head);

        // A plain anchor, not a JS-driven navigation: SvelteKit's client router
        // intercepts clicks on internal <a> hrefs anywhere in the document, so
        // this still navigates client-side rather than doing a full page load.
        const link = el('a', 'rp-open') as HTMLAnchorElement;
        link.href = `${base}/route/${id}`;
        link.appendChild(el('span', undefined, 'Open route'));
        // Decorative: the label already says what happens, so the arrow must not
        // be announced a second time.
        const arrow = el('span', 'rp-arrow', '→');
        arrow.setAttribute('aria-hidden', 'true');
        link.appendChild(arrow);
        content.appendChild(link);

        // A done route's pin is green; the popup follows it rather than
        // contradicting the thing the user just clicked.
        if (map!.getFeatureState({ source: 'routes', id })?.done) content.classList.add('is-done');

        new Popup({ closeButton: true, className: 'route-popup', maxWidth: '17rem' })
          .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
          .setDOMContent(content)
          .addTo(map!);
      });

      map.on('mouseenter', 'pins', (e) => {
        map!.getCanvas().style.cursor = 'pointer';
        const id = e.features?.[0]?.properties?.id;
        if (id) setHovered(String(id));
      });
      map.on('mouseleave', 'pins', () => {
        map!.getCanvas().style.cursor = '';
        // Leaving a dot that sat on a trail: the next move over the trail
        // must hover it again, not be swallowed as "no change".
        pointerTrail = null;
        setHovered(null);
      });
    });
  });

  onDestroy(() => {
    // If WebGL2 never initialized (e.g. no GPU context, as under jsdom in unit
    // tests), maplibre-gl leaves `painter` unset and `remove()` throws instead
    // of no-op'ing. Swallow that so teardown of a never-painted map is silent.
    try {
      map?.remove();
    } catch {
      /* map never finished initializing; nothing to remove */
    }
    removeProtocol('pmtiles');
  });

  // Bumped every time the pin source's data is replaced, so the feature-state
  // effects below can declare an explicit dependency on "the data currently in
  // the source" rather than relying on both effects happening to read `entries`
  // and hoping the scheduler runs them in source order.
  let dataVersion = $state(0);
  // Plain, non-reactive counter backing the bump above. `dataVersion++` would
  // read *and* write the reactive `dataVersion`, making the effect below
  // depend on the very state it writes — every write re-triggers the effect,
  // which writes again, forever (Svelte throws effect_update_depth_exceeded).
  // Deriving the new value from this untracked counter instead breaks that
  // self-dependency.
  let dataVersionCounter = 0;

  // Keep the pin source in step with the filtered entries. Without this,
  // MapView wrote the GeoJSON once inside map.on('load') and never again, so
  // narrowing the panel with search/filters left the map showing every pin.
  $effect(() => {
    const data = routesToGeoJSON(entries);
    if (!map || !loaded) return;
    (map.getSource('routes') as GeoJSONSource | undefined)?.setData(data);
    dataVersion = ++dataVersionCounter;
  });

  // The quiet label tier. Driven from the FULL in-region vocabulary the page
  // passes in, deliberately not from `entries` — `entries` is already narrowed
  // by the panel's search and filters, and narrowing the list must not
  // un-label the mountain underneath it.
  $effect(() => {
    const names = pathVocabulary;
    if (!map || !loaded) return;
    map.setFilter(NAMED_PATH_LAYER, pathNameFilter(names));
  });

  // Paint done state from the journal.
  $effect(() => {
    const done = new Set([...$journal.values()].filter((e) => e.done).map((e) => e.routeId));
    dataVersion; // re-run after the source data above is swapped
    if (!map || !loaded) return;
    // Every route the map can show, not only today's pins: inside an area the
    // lined routes are not pins, and a selected one's line must still read done.
    for (const e of openingEntries ?? entries) {
      if (!e.coords) continue;
      map.setFeatureState({ source: 'routes', id: e.id }, { done: done.has(e.id) });
      // The line reads done/to-do exactly as the pin does. promoteId on the
      // route-lines source (style.ts) is what makes a slug id match here.
      // Cleared as well as set, for the same reason the pin state is: a route
      // un-ticked in the journal must go back to to-do without a reload.
      if (e.hasLine) {
        map.setFeatureState({ source: ROUTE_LINE_SOURCE, id: e.id }, { done: done.has(e.id) });
      }
    }
  });

  // The selection the camera has already responded to.
  //
  // Plain and non-reactive on purpose: writing it must not re-trigger the effect
  // that reads it. The effect below has to re-run on every hover (it paints the
  // active pin), and the pins layer's own mouseenter/mouseleave fire constantly
  // as the pointer crosses pins -- which is exactly what panning does. Moving
  // the camera on every run therefore yanked the map back to the selected route
  // mid-pan, repeatedly. Measured: two flyTo calls from pointer movement alone,
  // returning the centre to the selection exactly. The camera belongs to the
  // user once it has arrived; it is the *change* of selection that owns it.
  let cameraFollowedId: string | null = null;

  // The lines for every route, fetched ONCE the first time a selection needs
  // them. Deliberately not part of routes-index.json: 184 entries would each
  // carry a few hundred coordinates for a shape only the selected route draws.
  let routeLines: FeatureCollection<LineString | MultiLineString, { routeId: string }> | null = null;
  // The one fetch, shared by every caller. A second call while the first is
  // in flight must wait for the SAME fetch, not resolve at once with
  // routeLines still null: a route picked from an area's list just after
  // entering it (whose trails had started the fetch) would otherwise fly to
  // its pin instead of framing its line.
  let routeLinesPromise: Promise<void> | null = null;

  function ensureRouteLines(): Promise<void> {
    return (routeLinesPromise ??= loadRouteLines());
  }

  async function loadRouteLines(): Promise<void> {
    try {
      const res = await fetch(`${base}/data/route-lines.geojson`);
      if (!res.ok) throw new Error(`HTTP ${res.status} for route lines`);
      routeLines = await res.json();
      const source = map?.getSource(ROUTE_LINE_SOURCE) as GeoJSONSource | undefined;
      if (source && routeLines) source.setData(routeLines);
      // The style names the image; the map has to be given it.
      if (map && !map.hasImage(ARROW_IMAGE)) map.addImage(ARROW_IMAGE, arrowImage());
    } catch (err) {
      // A failed fetch means no line draws, which is the same as a route that
      // has none — the map stays usable and the pin still carries the route.
      console.warn('MapView: could not load route lines', err);
    }
  }

  // Highlight and fly when the panel selects or hovers a route.
  $effect(() => {
    const { hoveredId, selectedId } = $selection;
    dataVersion; // re-run after the source data above is swapped
    if (!map || !loaded) return;
    const active = selectedId ?? hoveredId;
    for (const e of entries) {
      if (!e.coords) continue;
      map.setFeatureState({ source: 'routes', id: e.id }, { active: e.id === active });
    }
    const target = selectedId ? entries.find((e) => e.id === selectedId) : undefined;
    // The route's own line. Selection only — hovering fires constantly while
    // panning, and this both re-filters layers and moves the camera.
    // FILTER ONLY. This effect re-runs on every hover, and hover fires
    // constantly as the pointer crosses pins while panning — so anything that
    // moves the camera must live in the camera branch below, which runs once
    // per CHANGE of selection. Framing here yanked a panned view back on every
    // pointer sweep, the exact defect cameraFollowedId exists to prevent.
    if (target?.hasLine) {
      void ensureRouteLines().then(() => {
        // The selection may have moved on while the fetch was in flight; a
        // late arrival must not draw a route the user has left.
        if (!map || $selection.selectedId !== selectedId) return;
        map.setFilter('route-line-casing', routeLineFilter(selectedId));
        map.setFilter('route-line', routeLineFilter(selectedId));
        map.setFilter('route-line-arrows', routeLineFilter(selectedId));
        map.setFilter('route-line-active', activeSegmentFilter($selection.planSegmentIds));
      });
    } else {
      map.setFilter('route-line-casing', routeLineFilter(null));
      map.setFilter('route-line', routeLineFilter(null));
      map.setFilter('route-line-arrows', routeLineFilter(null));
      map.setFilter('route-line-active', activeSegmentFilter([]));
    }
    const approxRadius =
      target?.coordsSource === 'area-approx' && target.coordsAccuracyM
        ? target.coordsAccuracyM
        : null;

    // Show the uncertainty circle for the selected route and no other; an empty
    // collection is how it goes away again.
    (map.getSource('selected-uncertainty') as GeoJSONSource | undefined)?.setData(
      approxRadius && target?.coords
        ? {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [target.coords.lon, target.coords.lat] },
            properties: { coordsAccuracyM: approxRadius }
          }
        : { type: 'FeatureCollection', features: [] }
    );

    // Only a change of selection moves the camera. Recorded even when there is
    // nothing to fly to, so that selecting an unlocated route and then coming
    // back to a located one still counts as a change and still flies.
    if (selectedId !== cameraFollowedId) {
      cameraFollowedId = selectedId;
      if (target?.coords) {
        if (approxRadius) {
          // Do NOT fly to z14 here. That frames a ~1.5 km-wide view on a
          // position known to within kilometres, which asserts precisely the
          // precision this route does not have -- and it would push the circle
          // far outside the pane, leaving a full-screen tint with no visible
          // edge. Framing on the circle's own bounds instead makes the
          // uncertainty the subject: you see its whole extent, and the pin
          // sitting at the middle of it.
          map.fitBounds(uncertaintyBounds(target.coords.lon, target.coords.lat, approxRadius), {
            padding: 48,
            // A tight radius must not zoom in further than a surveyed route does.
            maxZoom: 14
          });
        } else if (target.hasLine) {
          // Framing the line rather than flying to the pin is the point of
          // having a line: you see the whole walk, not its trailhead.
          const coords = target.coords;
          const frame = () => {
            if (!map) return;
            const feature = routeLines?.features.find((f) => f.properties.routeId === target.id);
            const bounds = feature ? lineBounds(feature.geometry) : null;
            if (bounds) map.fitBounds(bounds, { padding: 64, maxZoom: 15 });
            else map.flyTo({ center: [coords.lon, coords.lat], zoom: 14, speed: 1.4 });
          };
          if (routeLines) frame();
          else {
            // First selection of the session: the file is still in flight, so
            // frame once it lands — and only if this selection is still the
            // one the camera is following, so a fast click-through does not
            // end on the wrong route's extent.
            void ensureRouteLines().then(() => {
              if (cameraFollowedId === selectedId && $selection.selectedId === selectedId) frame();
            });
          }
        } else {
          map.flyTo({ center: [target.coords.lon, target.coords.lat], zoom: 14, speed: 1.4 });
        }
      }
    }
  });

  // The area shapes. Only the shapes: names and colours are page data and
  // arrive as props. Fetched once on load; a failure leaves the map without
  // washes, which is the same as the page asking for none.
  async function loadAreas(): Promise<void> {
    try {
      const res = await fetch(`${base}/data/areas.geojson`);
      if (!res.ok) throw new Error(`HTTP ${res.status} for area shapes`);
      const shapes = (await res.json()) as NonNullable<typeof areaShapes>;
      (map?.getSource(AREA_SOURCE) as GeoJSONSource | undefined)?.setData(shapes);
      areaShapes = shapes;
    } catch (err) {
      console.warn('MapView: could not load areas', err);
    }
  }

  // Which washes draw. Filter only, so it is cheap to run on every change.
  $effect(() => {
    const filter = washFilter(washes);
    if (!map || !loaded) return;
    map.setFilter('area-fill', filter);
    map.setFilter('area-line', filter);
    map.setFilter('area-label', filter);
    // The wash under the pointer may just have gone (a click went into it, or
    // a tap on a phone, where no mouseleave follows). Untracked: this must
    // run when the washes change, not whenever the pointer moves.
    untrack(dropPointerArea);
  });

  $effect(() => {
    const filter = enteredFilter(enteredArea);
    if (!map || !loaded) return;
    map.setFilter('area-entered-fill', filter);
    map.setFilter('area-entered-line', filter);
  });

  // Colours and names arrive with areas.json on the page, possibly after the
  // map loaded.
  $effect(() => {
    const fill = areaFillPaint(areaColors)['fill-color'];
    const line = areaLinePaint(areaColors)['line-color'];
    const label = areaLabelLayout(areaNames)['text-field'];
    if (!map || !loaded) return;
    map.setPaintProperty('area-fill', 'fill-color', fill);
    map.setPaintProperty('area-line', 'line-color', line);
    map.setPaintProperty('area-entered-fill', 'fill-color', fill);
    map.setPaintProperty('area-entered-line', 'line-color', line);
    map.setLayoutProperty('area-label', 'text-field', label);
  });

  function openingBounds() {
    return boundsOf(openingEntries ?? entries);
  }

  /** True when a pin or cluster is drawn at this point: those own the pointer over a trail. */
  function onDot(point: { x: number; y: number }): boolean {
    return !!map && map.queryRenderedFeatures([point.x, point.y], { layers: ['pins', 'pins-cluster'] }).length > 0;
  }

  /** The pointer is no longer over a wash: lower it, and tell the page so its card goes. */
  function dropPointerArea(): void {
    if (pointerArea === null) return;
    pointerArea = null;
    onareahover(null, null);
  }

  // The area currently painted hovered. Plain, so writing it does not re-run
  // the effect that reads it.
  let paintedHover: string | null = null;

  // One hovered area at a time, from the pointer or from outside, so a panel
  // row and its wash always agree. Only a change touches feature-state.
  $effect(() => {
    const id = pointerArea ?? hoveredArea;
    if (!map || !loaded) return;
    if (id === paintedHover) return;
    if (paintedHover) map.setFeatureState({ source: AREA_SOURCE, id: paintedHover }, { hovered: false });
    if (id) map.setFeatureState({ source: AREA_SOURCE, id }, { hovered: true });
    paintedHover = id;
  });

  // The fit the camera has already made, by nonce. Plain and non-reactive for
  // the reason cameraFollowedId is: this effect re-runs whenever anything it
  // reads changes, and the camera must move once per request, never again on
  // a later run, or a hand-panned view snaps back to the area.
  let fittedNonce: number | null = null;

  $effect(() => {
    const request = fitArea;
    const shapes = areaShapes;
    if (!map || !loaded || !request || !shapes) return;
    if (request.nonce === fittedNonce) return;
    fittedNonce = request.nonce;
    if (request.id === null) {
      const bounds = openingBounds();
      if (bounds) map.fitBounds(bounds, { padding: 48 });
      return;
    }
    const feature = shapes.features.find((f) => f.properties.areaId === request.id);
    const bounds = feature ? areaBounds(feature.geometry) : null;
    if (bounds) map.fitBounds(bounds, { padding: 32 });
  });

  // The trail under the pointer, so a mousemove along one line reaches the
  // selection store once, not on every pixel.
  let pointerTrail: string | null = null;

  // Which trails draw. The lines are fetched the first time an area needs
  // them; the filter can be set before they land, and applies when they do.
  $effect(() => {
    const ids = trailIds;
    if (!map || !loaded || !map.getLayer('area-trails')) return;
    if (ids.length > 0) void ensureRouteLines();
    map.setFilter('area-trails', trailFilter(ids));
  });

  // The area colour arrives with the page's areas.json, as the wash colours do.
  $effect(() => {
    const color = areaTrailPaint(trailColor)['line-color'];
    const label = areaTrailLabelLayout(trailNames)['text-field'];
    if (!map || !loaded || !map.getLayer('area-trails')) return;
    map.setPaintProperty('area-trails', 'line-color', color);
    map.setLayoutProperty('area-trail-label', 'text-field', label);
  });

  // The route currently painted lifted. Plain, so writing it does not re-run
  // the effect that reads it; this effect is the one owner of `lifted`.
  let paintedLift: string | null = null;

  // One lifted trail at a time, and only one this area draws: a hovered pin
  // or a list row elsewhere must not lift a line that is not shown. Feature
  // state rather than a filter, because promoteId makes routeId the feature
  // id, so one state lifts every segment of the route together.
  $effect(() => {
    const id = liftedId && trailIds.includes(liftedId) ? liftedId : null;
    if (!map || !loaded || !map.getLayer('area-trails')) return;
    if (id === paintedLift) return;
    if (paintedLift) map.setFeatureState({ source: ROUTE_LINE_SOURCE, id: paintedLift }, { lifted: false });
    if (id) map.setFeatureState({ source: ROUTE_LINE_SOURCE, id }, { lifted: true });
    // Labels cannot read feature-state, so the name follows by filter.
    map.setFilter('area-trail-label', trailLabelFilter(id));
    paintedLift = id;
  });

  // Open dots inside an area, today's pins everywhere else.
  $effect(() => {
    const paint = pinsPaint(dotColor);
    if (!map || !loaded) return;
    for (const [prop, value] of Object.entries(paint)) {
      map.setPaintProperty('pins', prop as Parameters<MapLibreMap['setPaintProperty']>[1], value);
    }
    // Inside an area every unlined route is its own small dot. Clustered, an
    // area fitted at z12-13 (below clusterMaxZoom) drew grey count badges in
    // place of most of its dots (measured: 3 clusters and 1 dot in Atlantic
    // (West)). Outside an area the clusters stay, as they were.
    void (map.getSource('routes') as GeoJSONSource | undefined)?.setClusterOptions({ cluster: dotColor === null });
  });

  /**
   * An area's shape on screen, in map-container pixels and cut to the visible
   * map, or null when it is unknown or out of view. The page uses it to set a
   * card beside an area rather than over it.
   */
  export function areaBox(id: string): { left: number; top: number; right: number; bottom: number } | null {
    const feature = areaShapes?.features.find((f) => f.properties.areaId === id);
    if (!map || !feature) return null;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const [lon, lat] of feature.geometry.coordinates[0] ?? []) {
      const p = map.project([lon, lat]);
      left = Math.min(left, p.x); right = Math.max(right, p.x);
      top = Math.min(top, p.y); bottom = Math.max(bottom, p.y);
    }
    const canvas = map.getCanvas();
    left = Math.max(0, left); top = Math.max(0, top);
    right = Math.min(canvas.clientWidth, right); bottom = Math.min(canvas.clientHeight, bottom);
    return left < right && top < bottom ? { left, top, right, bottom } : null;
  }
</script>

<!-- data-map-ready flips only after the style loaded AND the pins layer was added,
     which is the one honest signal an outside test can assert on: WebGL pixels
     are not queryable from Playwright. -->
<div class="map" bind:this={container} data-testid="map" data-map-ready={loaded}></div>

<style>
  .map { width: 100%; height: 100%; min-height: 20rem; }

  /* The pin popup.
   *
   * :global because MapLibre builds this DOM itself, outside the component's
   * markup, so Svelte's scoping never reaches it. Everything is under
   * .route-popup (the className passed to the Popup constructor) so none of it
   * escapes onto MapLibre's other UI.
   *
   * Deliberately light in both themes. The popup is an annotation ON the map,
   * and buildStyle's cartography is pale whatever the chrome is doing; a dark
   * card here would sit heavier than the pins it describes. Its colours are the
   * pins' own — terracotta for to-do, moss for done — so nothing new is
   * introduced to the map's vocabulary.
   */
  .map :global(.route-popup) {
    --rp-paper: #f7f3ec;
    --rp-ink: #241f1a;
    --rp-accent: #c1663f;
    --rp-rule: rgb(36 31 26 / 0.16);
  }
  .map :global(.route-popup .rp.is-done) { --rp-accent: #4a6741; }

  .map :global(.route-popup .maplibregl-popup-content) {
    background: var(--rp-paper);
    color: var(--rp-ink);
    border-radius: 3px;
    padding: 0;
    overflow: hidden;
    box-shadow: 0 2px 10px rgb(36 31 26 / 0.18);
  }
  /* One border side per anchor carries the tip's colour; the rest are already
     transparent. Recolour all of them and only the visible one changes. */
  .map :global(.route-popup .maplibregl-popup-tip) {
    border-top-color: var(--rp-paper);
    border-bottom-color: var(--rp-paper);
    border-left-color: var(--rp-paper);
    border-right-color: var(--rp-paper);
  }
  .map :global(.route-popup .maplibregl-popup-close-button) {
    color: var(--rp-ink);
    opacity: 0.45;
    font-size: 1.1rem;
    line-height: 1;
    padding: 0.3rem 0.45rem;
  }
  .map :global(.route-popup .maplibregl-popup-close-button:hover) {
    background: transparent;
    opacity: 1;
  }

  /* The signature: a grade column ruled off from the name, as a printed
     climbing guide sets its route list. */
  .map :global(.route-popup .rp-head) {
    display: flex;
    align-items: stretch;
    gap: 0.7rem;
    padding: 0.7rem 1.6rem 0.7rem 0.85rem;
  }
  .map :global(.route-popup .rp-grade) {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding-right: 0.7rem;
    border-right: 1px solid var(--rp-rule);
    min-width: 2.1rem;
  }
  .map :global(.route-popup .rp-level) {
    font-size: 1.45rem;
    font-weight: 500;
    line-height: 1;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }
  .map :global(.route-popup .rp-stars) {
    color: var(--rp-accent);
    font-size: 0.5rem;
    line-height: 1;
    letter-spacing: 0.06em;
    /* Centred as a block: the tracking would otherwise push the run right of
       the numeral by its own trailing space. */
    margin: 0.25rem 0 0 0.06em;
  }
  .map :global(.route-popup .rp-title) {
    margin: 0;
    align-self: center;
    font-size: 0.9rem;
    font-weight: 600;
    line-height: 1.3;
  }

  .map :global(.route-popup .rp-open) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.55rem 0.85rem;
    border-top: 1px solid var(--rp-rule);
    color: var(--rp-accent);
    text-decoration: none;
    font-size: 0.68rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.12em;
  }
  .map :global(.route-popup .rp-open:hover) {
    background: color-mix(in srgb, var(--rp-accent) 9%, transparent);
  }
  .map :global(.route-popup .rp-open:focus-visible) {
    outline: 2px solid var(--rp-accent);
    outline-offset: -2px;
  }
  .map :global(.route-popup .rp-arrow) {
    transition: transform 120ms ease-out;
  }
  .map :global(.route-popup .rp-open:hover .rp-arrow) {
    transform: translateX(2px);
  }
  @media (prefers-reduced-motion: reduce) {
    .map :global(.route-popup .rp-arrow) { transition: none; }
    .map :global(.route-popup .rp-open:hover .rp-arrow) { transform: none; }
  }
</style>
