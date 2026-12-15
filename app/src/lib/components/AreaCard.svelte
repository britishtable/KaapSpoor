<script lang="ts">
  import { areaSummary, type AreaDef } from '../data/area-map';
  import type { RouteIndexEntry } from '../data/types';
  import { gradesText, routesText } from './area-summary';
  import RouteRow from './RouteRow.svelte';

  let {
    area,
    entries,
    titleOf,
    explore,
    onexplore,
    choosable = false,
    doneIds = new Set<string>()
  }: {
    area: AreaDef;
    entries: RouteIndexEntry[];
    titleOf: (id: string) => string;
    /** On a phone the card is a step before going in, so it carries the way in. */
    explore: boolean;
    onexplore: () => void;
    /** In the panel, the picks are route rows that open their route; in the
     *  floating card, which never takes the pointer, they are plain text. */
    choosable?: boolean;
    doneIds?: Set<string>;
  } = $props();

  let pickRoutes = $derived(
    area.popular
      .map((p) => entries.find((e) => e.id === p.routeId))
      .filter((e): e is RouteIndexEntry => e !== undefined)
  );

  let summary = $derived(areaSummary(entries, area.id));
  let line = $derived([routesText(summary.routes), gradesText(summary)].filter(Boolean).join(' · '));
</script>

<article class="card" style:--area={area.color}>
  <h2><span class="swatch" aria-hidden="true"></span>{area.name}</h2>
  <p class="summary" data-testid="area-summary">{line}</p>
  {#if area.overview}<p class="overview">{area.overview}</p>{/if}
  {#if choosable && pickRoutes.length}
    <h3>Popular</h3>
    {#each pickRoutes as route (route.id)}
      <RouteRow {route} done={doneIds.has(route.id)} />
    {/each}
  {:else if !choosable && area.popular.length}
    <h3>Popular</h3>
    <ol class="popular">
      {#each area.popular as pick (pick.routeId)}
        <li>{titleOf(pick.routeId)}</li>
      {/each}
    </ol>
  {/if}
  {#if explore}
    <button type="button" class="explore" onclick={onexplore}>Explore {area.short}</button>
  {/if}
</article>

<style>
  .card { border-top: 4px solid var(--area); padding-top: 0.6rem; }
  h2 { display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.2rem; font-size: 1.15rem; }
  .swatch { width: 0.9rem; height: 0.9rem; border-radius: 3px; background: var(--area); flex: none; }
  .summary { margin: 0 0 0.5rem; font-size: 0.85rem; opacity: 0.75; font-variant-numeric: tabular-nums; }
  .overview { margin: 0 0 0.6rem; line-height: 1.45; font-size: 0.92rem; }
  h3 {
    margin: 0 0 0.25rem;
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    opacity: 0.7;
  }
  .popular { margin: 0; padding-left: 1.3rem; font-size: 0.92rem; line-height: 1.5; }
  .explore {
    display: block;
    width: 100%;
    min-height: 48px;
    margin-top: 0.85rem;
    border: none;
    border-radius: 6px;
    /* The area colour darkened toward black, so white text stays AA on every
       one of the eleven colours. */
    background: color-mix(in srgb, var(--area) 62%, black);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .explore:focus-visible { outline: 3px solid var(--area); outline-offset: 2px; }
</style>
