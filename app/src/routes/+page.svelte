<script lang="ts">
  import { buildAreaTree } from '$lib/data/areas';
  import { filterEntries, type FilterOptions } from '$lib/data/filter';
  import { doneRouteIds } from '$lib/journal/store';
  import AreaTree from '$lib/components/AreaTree.svelte';
  import Filters from '$lib/components/Filters.svelte';
  import MapView from '$lib/components/MapView.svelte';
  import BottomSheet from '$lib/components/BottomSheet.svelte';
  import RoutePreview from '$lib/components/RoutePreview.svelte';
  import { selection, clearSelection } from '$lib/map/selection';
  import { entriesInRegion, currentRegion } from '$lib/map/region';
  import RegionSwitch from '$lib/components/RegionSwitch.svelte';
  import LayersSheet from '$lib/components/LayersSheet.svelte';
  import TerrainToggle from '$lib/components/TerrainToggle.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  let opts = $state<FilterOptions>({ query: '', status: 'all', located: 'all' });
  let doneIds = $derived($doneRouteIds);
  // Only what this build can actually show. The camera is clamped to the region
  // and there is no basemap beyond it, so the other areas offered routes that
  // could never be reached — 51 of them, pinned over blank background.
  let regional = $derived(entriesInRegion(data.entries, $currentRegion));
  let shown = $derived(filterEntries(regional, opts, doneIds));
  let tree = $derived(buildAreaTree(shown));
  // The union of every in-region route's named paths. Derived from `regional`,
  // NOT `shown`: searching the list must not un-label the mountain underneath
  // it. See the MapView effect that consumes this.
  let pathVocabulary = $derived([...new Set(regional.flatMap((e) => e.mentionedPaths))]);
</script>

<h1 class="visually-hidden">KaapSpoor</h1>

<div class="split">
  <div class="map-pane">
    <!-- Pins follow the filters, so filtering the list filters the map too. -->
    <MapView entries={shown} {pathVocabulary} />
    <div class="map-tools">
      <RegionSwitch />
      <TerrainToggle />
      <LayersSheet />
    </div>
  </div>
  <!-- A region with no guide routes (Hex River) gives the whole screen to the map. -->
  {#if regional.length}
  <BottomSheet>
    <!-- Selecting a route turns the panel into that route, filters and all:
         leaving the search box up would let a filter drop the very route being
         read out of the list underneath it. The filter state itself survives in
         `opts`, so closing the preview restores the list exactly as it was. -->
    {#if $selection.selectedId}
      <RoutePreview routeId={$selection.selectedId} onclose={clearSelection} />
    {:else}
      <Filters bind:value={opts} />
      <AreaTree nodes={tree} {doneIds} />
    {/if}
  </BottomSheet>
  {/if}
</div>

<style>
  /* Fill whatever height the layout's <main> gives us. Never hard-code the
     header's height: a magic number silently desyncs the moment the header
     changes, leaving either a gap or an overflowing page. */
  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 22rem;
    height: 100%;
  }
  /* Both axes need the explicit zero minimum. Without min-height, MapView's
     own min-height becomes this pane's min-content floor, which a 1fr track
     cannot shrink below — so a short landscape screen overflows the split
     and the page starts scrolling. */
  .map-pane { min-width: 0; min-height: 0; position: relative; }
  /* Map controls of the app's own, over the map's top-left corner: MapLibre's
     own controls hold the right side. */
  .map-tools {
    position: absolute;
    top: 10px;
    left: 10px;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    max-width: calc(100% - 70px);
  }

  @media (max-width: 48rem) {
    .split { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1fr) auto; }
  }

  /* The h1 stays for document structure and the existing test, but the map is
     the page's real content so it should not take vertical space. */
  .visually-hidden {
    position: absolute;
    width: 1px; height: 1px;
    margin: -1px; padding: 0; border: 0;
    clip-path: inset(50%);
    overflow: hidden;
    white-space: nowrap;
  }
</style>
