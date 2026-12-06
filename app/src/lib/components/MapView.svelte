<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { base } from '$app/paths';
  import {
    addProtocol,
    removeProtocol,
    setWorkerUrl,
    Map as MapLibreMap,
    Popup,
    NavigationControl,
    AttributionControl,
    type GeoJSONSource
  } from 'maplibre-gl';
  import { createTileProtocol, releaseRegion } from '$lib/map/tiles';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import {
    buildStyle, SHIPPED_BASEMAP, pathNameFilter, NAMED_PATH_LAYER, terrainSource, type Basemap
  } from '$lib/map/style';
  import {
    ROUTE_LINE_SOURCE, routeLineFilter, activeSegmentFilter, lineBounds,
    ARROW_IMAGE, arrowImage
  } from '$lib/map/route-lines';
  import {
    AREA_SOURCE, AREA_WASH_MAX_ZOOM, washFilter, enteredFilter, areaFillPaint, areaLinePaint, areaLabelLayout, areaBounds,
    trailFilter, trailLabelFilter, areaTrailPaint, areaTrailLabelLayout
  } from '$lib/map/area-style';
  import { addAreaLayers, wireAreaEvents, setWashThreshold, WASH_LAYERS } from '$lib/map/area-layers';
  import type { FeatureCollection, LineString, MultiLineString, Polygon } from 'geojson';
  import { routesToGeoJSON, boundsOf } from '$lib/map/geojson';
  import { pinsPaint, uncertaintyPaint, uncertaintyBounds } from '$lib/map/pins';
  import { summariseGrade } from '$lib/data/grade';
  import { selection, setHovered, setSelected, clearSelection } from '$lib/map/selection';
  import { doneRouteIds } from '$lib/journal/store';
  import { currentRegion, type Region } from '$lib/map/region';
  import { regionContaining } from '$lib/map/region';
  import { POSITION_SOURCE, POSITION_LAYERS, positionFeatures } from '$lib/map/position-layer';
  import { livePosition, startLive, stopLive } from '$lib/position/live';
  import LocateButton from './LocateButton.svelte';
  import TrackButton from './TrackButton.svelte';
  import { trackState, initTrack, startTrack, stopTrack, clearTrack } from '$lib/track/recorder';
  import { webTrackSource } from '$lib/track/web-source';
  import { toGpx } from '$lib/track/track';
  import { NATIVE } from '$lib/native/flag';
  import { landmarkFor, landmarkPopup, type Landmark } from '$lib/map/landmarks';
  import { featureInfo } from '$lib/map/feature-info';
  import { imagery, imagerySource, imageryLayer, HIDDEN_UNDER_IMAGERY } from '$lib/map/imagery';
  import { packs } from '$lib/map/packs';
  import { POI_KINDS } from '$lib/map/style';
  import { layerVisibility, applyVisibility } from '$lib/map/layer-groups';
  import { terrain3d, TERRAIN_EXAGGERATION, TERRAIN_PITCH } from '$lib/map/terrain';
  import {
    NETWORK_LAYERS, networkSummary, fullFeature, withLabelPoints, tripLabelPoints, tripSummary
  } from '$lib/map/network';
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
    washMaxZoom = AREA_WASH_MAX_ZOOM,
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
    /** Fit this area's shape once per nonce; a null id returns to the opening view.
     *  `maxZoom` caps the fit, so a level's own washes arrive at full strength. */
    fitArea?: { id: string | null; nonce: number; maxZoom?: number } | null;
    /** The current level's wash threshold: the washes' zoom range and fade
     *  follow it (area-style's washMaxZoom). */
    washMaxZoom?: number;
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
  const regionMaxBounds = (r: Region): [[number, number], [number, number]] => [
    [r.bbox.west - 0.3, r.bbox.south - 0.3],
    [r.bbox.east + 0.3, r.bbox.north + 0.3]
  ];
  const regionFrame = (r: Region): [[number, number], [number, number]] => {
    const b = r.focus ?? r.bbox;
    return [[b.west, b.south], [b.east, b.north]];
  };

  // The region whose style the map is showing. Plain, not $state: the effect
  // that swaps styles compares against it and must not depend on its own write.
  let shownRegion: Region = $currentRegion;

  onMount(() => {
    // maplibre-gl resolves its worker script relative to import.meta.url of
    // whichever bundle chunk it ends up in, which after a Vite build is a
    // hashed chunk URL, not the package's own dist/ directory — so the
    // worker (and its "./maplibre-gl-shared.mjs" relative import) 404 unless
    // both are copied into static/ and pointed at explicitly. Without this,
    // the map never fires its 'load' event and data-map-ready never flips.
    setWorkerUrl(`${base}/maplibre/maplibre-gl-worker.mjs`);

    // pmtiles:// URLs need their protocol registered before the style loads.
    const protocol = createTileProtocol();
    addProtocol('pmtiles', protocol.tile);

    map = new MapLibreMap({
      container,
      style: buildStyle(basemap, base, shownRegion),
      attributionControl: false, // added explicitly below so it is never dropped
      maxBounds: regionMaxBounds(shownRegion),
      maxPitch: 75
    });

    // Test-only hook: WebGL pixels are not queryable from Playwright, and
    // maplibre-gl attaches the instance nowhere else reachable from the DOM,
    // so e2e specs that need to assert on real MapLibre state (feature-state
    // binding, rendered pin counts) read this property off the map container.
    // It is inert in production — nothing in the app reads it back.
    (container as HTMLDivElement & { __maplibreMap?: MapLibreMap }).__maplibreMap = map;

    map.addControl(new AttributionControl({ compact: true }));
    // MapLibre opens a compact attribution expanded; on a phone that is a two-line bar over
    // the map and the locate button. Folded to its (i), it opens on a tap.
    map.once('load', () =>
      container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
    );
    // The compass shows once the map can tilt and turn (3D), and resets north.
    map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    // No GeolocateControl: LocateButton below is the one locate button, on the
    // web and in the app, and it runs the GPS only once the hiker taps it.
    // Dragging the map hands the camera back to the hiker.
    map.on('dragstart', () => (following = false));

    // A region with a walking-area focus (Hex River) opens on it; Cape Town opens as the
    // area map frames it.
    const bounds = shownRegion.focus ? regionFrame(shownRegion) : openingBounds();
    if (bounds) map.fitBounds(bounds, { padding: 48, animate: false });

    // Runtime sources and layers live in the style, so a region switch's new
    // style drops them: they are added again on every style load, not once.
    map.on('style.load', addRuntimeLayers);

    registerHandlers();
  });

  let areaEventsWired = false;

  function addRuntimeLayers(): void {
      if (!map) return;
      // A style swapped in by a region switch starts with an empty line source.
      if (routeLines) {
        (map.getSource(ROUTE_LINE_SOURCE) as GeoJSONSource | undefined)?.setData(routeLines);
        if (!map.hasImage(ARROW_IMAGE)) map.addImage(ARROW_IMAGE, arrowImage());
      }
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

      addAreaLayers(map, {
        washes, enteredArea, areaColors, areaNames, washMaxZoom, trailColor, trailNames
      });
      void loadAreas();
      // The area events need the area layers, and are layer-scoped, so they outlive a style
      // swap: wired once, on the first style load.
      if (!areaEventsWired) {
        areaEventsWired = true;
        wireAreaEvents(map, {
        onAreaMove: (id, point) => {
          pointerArea = id;
          onareahover(id, point);
        },
        onAreaLeave: dropPointerArea,
        onAreaClick: (id) => onareaclick(id),
        onTrailMove: (id) => {
          // Only a change reaches the store.
          if (id === pointerTrail) return;
          pointerTrail = id;
          setHovered(id);
        },
        onTrailLeave: () => {
          pointerTrail = null;
          setHovered(null);
        },
        onTrailClick: (id) => setSelected(id),
        onBlankClick: () => onblankclick(),
        onZoom: (z) => onzoom(z),
        washMaxZoom: () => washMaxZoom
      });
      }

      // The breadcrumb track, under the hiker's dot: a white casing so it reads over any line.
      map.addSource('track', { type: 'geojson', data: trackLine($trackState.points) });
      map.addLayer({
        id: 'track-casing', type: 'line', source: 'track',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.9 }
      });
      map.addLayer({
        id: 'track-line', type: 'line', source: 'track',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#1b2a4a', 'line-width': 3 }
      });

      // The hiker's dot, last so it sits above every pin.
      map.addSource(POSITION_SOURCE, { type: 'geojson', data: positionFeatures($livePosition.fix) });
      for (const layer of POSITION_LAYERS) map.addLayer(layer);

      // A new style starts with every layer visible and no terrain: both go on again.
      applyVisibility(map, $layerVisibility);
      imageryShown = null;
      showImagery();
      if ($terrain3d) showTerrain();
      void loadNetwork(shownRegion.id);
      void loadTrip(shownRegion.id);
      void loadLandmarks(shownRegion.id);

      loaded = true;
      dataVersion = ++dataVersionCounter;
  }

  $effect(() => {
    const vis = $layerVisibility;
    if (map && loaded) {
      applyVisibility(map, vis);
      imageryShown = null;
      showImagery();
    }
  });

  // Satellite under the lines and labels, when chosen. Offline imagery only once its pack is
  // on the phone; until then the drawn map shows.
  let imageryShown: string | null = null;
  function showImagery(): void {
    if (!map) return;
    const kind = $imagery === 'sat-offline' && $packs[shownRegion.id]?.state !== 'ready' ? 'map' : $imagery;
    const key = `${kind}:${shownRegion.id}`;
    if (key === imageryShown) return;
    imageryShown = key;
    if (map.getLayer('imagery')) map.removeLayer('imagery');
    if (map.getSource('imagery')) map.removeSource('imagery');
    const src = imagerySource(kind, base, shownRegion);
    if (src) {
      map.addSource('imagery', src);
      // Just above the background: every drawn line and label stays on top.
      const above = map.getStyle().layers[1]?.id;
      map.addLayer(imageryLayer(), above);
    }
    for (const id of HIDDEN_UNDER_IMAGERY) {
      if (!map.getLayer(id)) continue;
      const hiddenByToggle = id === 'hillshade' && !$layerVisibility.hillshade;
      map.setLayoutProperty(id, 'visibility', src || hiddenByToggle ? 'none' : 'visible');
    }
  }

  $effect(() => {
    void $imagery;
    void $packs;
    if (map && loaded) showImagery();
  });

  // 3D: the terrain under the map and the camera tilted to see it; flat again off.
  // Acts on a change only: a style load re-attaches terrain in addRuntimeLayers
  // and must not also move the camera. Plain, not $state, for the same reason
  // as shownRegion.
  let terrainShown = false;
  $effect(() => {
    const on = $terrain3d;
    if (!map || !loaded || on === terrainShown) return;
    terrainShown = on;
    if (on) {
      showTerrain();
      map.easeTo({ pitch: TERRAIN_PITCH, duration: 600 });
    } else {
      map.setTerrain(null);
      // Removed, not just detached: a declared source keeps its archive in memory.
      if (map.getSource('terrain')) map.removeSource('terrain');
      map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
    }
  });

  function showTerrain(): void {
    if (!map) return;
    if (!map.getSource('terrain')) map.addSource('terrain', terrainSource(base, shownRegion));
    map.setTerrain({ source: 'terrain', exaggeration: TERRAIN_EXAGGERATION });
  }

  // The current region's whole network, so a tapped line is measured end to end.
  let network: { id: string; data: { features: never[] } } | null = null;
  async function loadNetwork(id: string): Promise<void> {
    try {
      if (network?.id !== id) {
        const res = await fetch(`${base}/data/network-${id}.geojson`);
        if (!res.ok) return;
        network = { id, data: await res.json() };
      }
      // The lines plus a name point for each; a new style starts from the bare file.
      if (network && map && shownRegion.id === id) {
        (map.getSource('network') as GeoJSONSource | undefined)?.setData(withLabelPoints(network.data as never) as never);
      }
    } catch {
      /* lines still draw from the style's own URL; only the names are missing */
    }
  }

  // The trip's days plus a label point each (name, distance, climb).
  async function loadTrip(id: string): Promise<void> {
    try {
      const res = await fetch(`${base}/data/trip-${id}.geojson`);
      if (!res.ok || !map || shownRegion.id !== id) return;
      (map.getSource('trip') as GeoJSONSource | undefined)?.setData(tripLabelPoints(await res.json()) as never);
    } catch {
      /* the day lines still draw from the style's own URL; only their labels are missing */
    }
  }

  // What each landmark is, from landmarks-<region>.json (sourced text, loaded once per region).
  let landmarks: { id: string; list: Landmark[] } = { id: '', list: [] };
  async function loadLandmarks(id: string): Promise<void> {
    try {
      if (landmarks.id !== id) {
        const res = await fetch(`${base}/data/landmarks-${id}.json`);
        landmarks = { id, list: res.ok ? (await res.json()).landmarks : [] };
      }
      if (!map || shownRegion.id !== id) return;
      (map.getSource('landmarks') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: landmarks.list.map((l) => ({
          type: 'Feature', properties: { name: l.name, kind: l.kind },
          geometry: { type: 'Point', coordinates: [l.lon, l.lat] }
        }))
      });
    } catch {
      landmarks = { id, list: [] };
    }
  }

  const LANDMARK_LAYERS = [
    'peaks-dot', 'peaks-headline', 'peaks-major', 'peaks-minor', 'landmark-places',
    ...POI_KINDS.flatMap(([k]) => [`pois-${k}`, `pois-${k}-dot`])
  ];

  /** The landmark under a tap, if any: a 10 px box, because labels and dots are small targets. */
  function landmarkAt(p: { x: number; y: number }) {
    if (!map) return null;
    const layers = LANDMARK_LAYERS.filter((id) => map!.getLayer(id));
    return map.queryRenderedFeatures([[p.x - 10, p.y - 10], [p.x + 10, p.y + 10]], { layers })[0] ?? null;
  }

  function showLandmark(f: NonNullable<ReturnType<typeof landmarkAt>>): void {
    const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates;
    const props = f.properties ?? {};
    const kind = props.kind ?? (f.layer.id.startsWith('peaks') ? 'peak' : null);
    const entry = landmarks.id === shownRegion.id ? landmarkFor(landmarks.list, { name: props.name, lon, lat }) : null;
    const pop = landmarkPopup(entry, { name: props.name, ele: props.ele, kind });
    const box = document.createElement('div');
    box.className = 'np lm';
    const line = (cls: string, text: string) => {
      const el = document.createElement('div');
      el.className = cls;
      el.textContent = text;
      box.appendChild(el);
      return el;
    };
    line('np-title', pop.title);
    line('np-dist', pop.sub);
    if (pop.text) line('lm-text', pop.text);
    else line('np-note', 'Nothing published about this place was found when the map was made.');
    if (pop.sources.length) {
      const src = line('lm-src', 'From: ');
      pop.sources.forEach((s, i) => {
        const a = document.createElement('a');
        a.href = s.url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.title = s.title;
        a.textContent = s.host;
        src.appendChild(a);
        if (i < pop.sources.length - 1) src.appendChild(document.createTextNode(', '));
      });
    }
    track(new Popup({ closeButton: true, className: 'net-popup', maxWidth: '20rem' }))
      .setLngLat([lon, lat])
      .setDOMContent(box)
      .addTo(map!);
  }

  function showInfo(info: { title: string; lines: string[] }, at: { lng: number; lat: number }): void {
    const box = document.createElement('div');
    box.className = 'np';
    const t = document.createElement('div');
    t.className = 'np-title';
    t.textContent = info.title;
    box.appendChild(t);
    for (const l of info.lines) {
      const el = document.createElement('div');
      el.className = 'np-dist';
      el.textContent = l;
      box.appendChild(el);
    }
    track(new Popup({ closeButton: true, className: 'net-popup', maxWidth: '18rem' }))
      .setLngLat(at)
      .setDOMContent(box)
      .addTo(map!);
  }

  // Popups are DOM, not style: a region switch closes them by hand.
  const openPopups = new Set<Popup>();
  function track(p: Popup): Popup {
    openPopups.add(p);
    p.on('close', () => openPopups.delete(p));
    return p;
  }

  // Layer-scoped handlers belong to the map, not the style, so they survive a
  // style swap and are registered once.
  function registerHandlers(): void {
      if (!map) return;
      // A landmark answers a tap before any line under it.
      map.on('click', (e) => {
        const lm = landmarkAt(e.point);
        if (lm) return showLandmark(lm);
        // Route and trip lines answer for themselves (their own handlers); anything else
        // drawn from the map data says what it is.
        const box = [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]] as [[number, number], [number, number]];
        const owned = ['trip-line', ...NETWORK_LAYERS].filter((id) => map!.getLayer(id));
        if (map!.queryRenderedFeatures(box, { layers: owned }).length) return;
        const plain = ['paths', 'waterways', 'cliffs', 'cliffs-teeth'].filter((id) => map!.getLayer(id));
        const f = map!.queryRenderedFeatures(box, { layers: plain })[0];
        if (f) showInfo(featureInfo(f.sourceLayer ?? '', f.properties ?? {}), e.lngLat);
      });
      // A day of the trip says its distance, climb and what to know.
      map.on('click', 'trip-line', (e) => {
        if (landmarkAt(e.point)) return;
        const f = e.features?.[0];
        // A network line on top of the trip answers the tap instead.
        if (!f || map!.queryRenderedFeatures(e.point, { layers: [...NETWORK_LAYERS] }).length) return;
        const t = tripSummary(f as never);
        const box = document.createElement('div');
        box.className = 'np';
        for (const [cls, text] of [
          ['np-title', t.title], ['np-dist', t.stats], ['np-note', t.note],
          ['np-water', t.water ? `Water: ${t.water}` : null], ['np-water', t.streams], ['lm-src', t.source]
        ] as const) {
          if (!text) continue;
          const line = document.createElement('div');
          line.className = cls;
          line.textContent = text;
          box.appendChild(line);
        }
        track(new Popup({ closeButton: true, className: 'net-popup', maxWidth: '18rem' }))
          .setLngLat(e.lngLat)
          .setDOMContent(box)
          .addTo(map!);
      });
      // A network line says what it is, how long, how it was placed, and what to know.
      for (const layer of NETWORK_LAYERS) {
        map.on('click', layer, (e) => {
          const f = e.features?.[0];
          if (!f || landmarkAt(e.point)) return;
          const whole = network?.id === shownRegion.id ? network.data : null;
          const s = networkSummary(fullFeature(whole, f as never) as never);
          const box = document.createElement('div');
          box.className = 'np';
          for (const [cls, text] of [['np-title', s.title], ['np-dist', s.distance], ['np-basis', s.basis], ['np-note', s.note]] as const) {
            if (!text) continue;
            const line = document.createElement('div');
            line.className = cls;
            line.textContent = text;
            box.appendChild(line);
          }
          track(new Popup({ closeButton: true, className: 'net-popup', maxWidth: '18rem' }))
            .setLngLat(e.lngLat)
            .setDOMContent(box)
            .addTo(map!);
        });
        map.on('mouseenter', layer, () => (map!.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', layer, () => (map!.getCanvas().style.cursor = ''));
      }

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

        track(new Popup({ closeButton: true, className: 'route-popup', maxWidth: '17rem' }))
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
  }

  // A region switch: the other region's selection means nothing here, the
  // camera is clamped to the new bbox, and its archives replace the old ones.
  // Only the shown region's archives are read, so only they are held in memory.
  $effect(() => {
    const region = $currentRegion;
    if (!map || region.id === shownRegion.id) return;
    const left = shownRegion;
    shownRegion = region;
    clearSelection();
    for (const p of [...openPopups]) p.remove();
    loaded = false;
    map.setMaxBounds(null);
    map.setStyle(buildStyle(basemap, base, region), { diff: false });
    map.fitBounds(regionFrame(region), { padding: 48, animate: false });
    map.setMaxBounds(regionMaxBounds(region));
    // The old style's sources are gone with setStyle; their archives can go too.
    releaseRegion(left.id);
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
    if (liveToken) stopLive(liveToken);
  });

  // The breadcrumb track. The Android app resumes it at start-up (native/start.ts); the web
  // starts its recorder here, foreground only.
  if (!NATIVE) void initTrack(webTrackSource).catch(() => {});

  function trackLine(points: { lon: number; lat: number }[]) {
    return {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: points.map((p) => [p.lon, p.lat]) }
    };
  }

  $effect(() => {
    const pts = $trackState.points;
    if (!map || !loaded) return;
    (map.getSource('track') as GeoJSONSource | undefined)?.setData(trackLine(pts));
  });

  async function exportTrack(): Promise<void> {
    const pts = $trackState.points;
    const day = new Date(pts[0]?.at ?? Date.now()).toISOString().slice(0, 10);
    const name = `kaapspoor-track-${day}.gpx`;
    const gpx = toGpx(pts, `KaapSpoor track ${day}`);
    if (NATIVE) {
      const { shareFile } = await import('$lib/native/export');
      await shareFile(name, gpx, 'KaapSpoor track');
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  }

  // Where am I. The watch runs only between the hiker's taps; the camera follows
  // the dot until the hiker drags the map, and a tap then brings it back.
  let liveToken: symbol | null = null;
  let following = $state(false);
  let centred = false;

  function toggleLocate(): void {
    if ($livePosition.on && following) {
      stopLive(liveToken ?? undefined);
      liveToken = null;
      following = false;
      return;
    }
    if (!$livePosition.on) {
      liveToken = startLive();
      centred = false;
    }
    following = true;
    const fix = $livePosition.fix;
    // A fix in the other region is offered as a switch; panning would only hit the mask.
    if (fix && map && !elsewhere) map.easeTo({ center: [fix.lon, fix.lat], zoom: Math.max(map.getZoom(), 14) });
  }

  // The region the fix is in, when it is not the one on screen: the camera is
  // clamped to the shown region, so following would only pan into the mask.
  let elsewhere = $derived.by(() => {
    const fix = $livePosition.fix;
    if (!fix) return null;
    const r = regionContaining(fix.lon, fix.lat);
    return r && r.id !== $currentRegion.id ? r : null;
  });

  $effect(() => {
    const fix = $livePosition.fix;
    if (!map || !loaded) return;
    (map.getSource(POSITION_SOURCE) as GeoJSONSource | undefined)?.setData(positionFeatures(fix));
    if (!fix || !following || elsewhere) return;
    if (!centred) {
      centred = true;
      map.easeTo({ center: [fix.lon, fix.lat], zoom: Math.max(map.getZoom(), 14) });
    } else {
      map.easeTo({ center: [fix.lon, fix.lat] });
    }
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
    const done = $doneRouteIds;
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
      // Forget the failed fetch, so the next caller (another area, a route
      // chosen) tries again instead of sharing this failure for the session.
      routeLinesPromise = null;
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
    for (const id of WASH_LAYERS) map.setFilter(id, filter);
    // The wash under the pointer may just have gone (a click went into it, or
    // a tap on a phone, where no mouseleave follows). Untracked: this must
    // run when the washes change, not whenever the pointer moves.
    untrack(dropPointerArea);
  });

  // The level's wash threshold: the layers' zoom range and their fade, from
  // the one value the page's `browsing` reads too.
  $effect(() => {
    const maxZoom = washMaxZoom;
    if (!map || !loaded) return;
    setWashThreshold(map, maxZoom);
    // A wash the pointer is on may just have passed its new threshold.
    if (map.getZoom() >= maxZoom) untrack(dropPointerArea);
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

  /** fitBounds options with the request's cap; an explicit maxZoom: undefined makes MapLibre 6 frame on NaN. */
  const fitOptions = (padding: number, maxZoom: number | undefined) =>
    maxZoom === undefined ? { padding } : { padding, maxZoom };

  $effect(() => {
    const request = fitArea;
    const shapes = areaShapes;
    if (!map || !loaded || !request || !shapes) return;
    if (request.nonce === fittedNonce) return;
    fittedNonce = request.nonce;
    if (request.id === null) {
      const bounds = openingBounds();
      if (bounds) map.fitBounds(bounds, fitOptions(48, request.maxZoom));
      return;
    }
    const feature = shapes.features.find((f) => f.properties.areaId === request.id);
    const bounds = feature ? areaBounds(feature.geometry) : null;
    if (bounds) map.fitBounds(bounds, fitOptions(32, request.maxZoom));
  });

  // The trail under the pointer, so a mousemove along one line reaches the
  // selection store once, not on every pixel.
  let pointerTrail: string | null = null;

  // Which trails draw. The lines are fetched the first time an area needs
  // them; the filter can be set before they land, and applies when they do.
  // The trails the lines were last asked for. trailIds is rebuilt as a new array whenever
  // the page re-derives it (the journal loading, for one), so the same trails must not
  // count as a new caller: after a failed fetch, only a real change or a chosen route
  // tries again.
  let trailsAskedFor = '';
  $effect(() => {
    const ids = trailIds;
    if (!map || !loaded || !map.getLayer('area-trails')) return;
    const key = ids.join(',');
    if (ids.length > 0 && key !== trailsAskedFor) void ensureRouteLines();
    trailsAskedFor = key;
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
<div class="wrap">
  <div class="map" bind:this={container} data-testid="map" data-map-ready={loaded}></div>
  <div class="locate-slot">
    <TrackButton
      recording={$trackState.recording}
      points={$trackState.points}
      problem={$trackState.problem}
      onstart={() => void startTrack()}
      onstop={() => void stopTrack()}
      onexport={() => void exportTrack().catch((e) => console.warn('track export failed', e))}
      onclear={() => void clearTrack()} />
    <LocateButton
      on={$livePosition.on}
      {following}
      problem={$livePosition.problem}
      {elsewhere}
      ontoggle={toggleLocate}
      onswitch={(r) => { centred = false; following = true; currentRegion.set(r); }} />
  </div>
</div>

<style>
  .wrap { position: relative; width: 100%; height: 100%; }
  .map :global(.net-popup .maplibregl-popup-content) { padding: 0.6rem 2.6rem 0.6rem 0.8rem; color: #241f1a; }
  /* A thumb-sized close target: MapLibre's default x is about 15 px. */
  .map :global(.maplibregl-popup-close-button) {
    width: 40px; height: 40px; font-size: 1.5rem; line-height: 1; color: #555;
  }
  .map :global(.net-popup .np-title) { font-weight: 600; font-size: 0.95rem; }
  .map :global(.net-popup .np-dist) { font-size: 0.85rem; margin-top: 0.1rem; }
  .map :global(.net-popup .np-basis) { font-size: 0.8rem; margin-top: 0.35rem; color: #6a4c93; }
  .map :global(.net-popup .np-note) { font-size: 0.8rem; margin-top: 0.35rem; }
  .map :global(.net-popup .np-water) { font-size: 0.8rem; margin-top: 0.35rem; color: #1f5f8b; }
  .map :global(.net-popup .lm-text) { font-size: 0.85rem; line-height: 1.4; margin-top: 0.4rem; }
  .map :global(.net-popup .lm-src) { font-size: 0.72rem; margin-top: 0.45rem; color: #666; }
  .map :global(.net-popup .lm-src a) { color: #2f6f9f; }
  .map { width: 100%; height: 100%; min-height: 20rem; }
  /* Above the compact attribution, where a thumb reaches on a phone. */
  .locate-slot {
    position: absolute; right: 10px; bottom: 36px; z-index: 2;
    display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
  }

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
