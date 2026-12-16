<script lang="ts">
  /** Under a purpose the panel is one flat list: the region's, or the area entered. */
  import type { RouteIndexEntry } from '../data/types';
  import type { AreaDef } from '../data/area-map';
  import RouteRow from './RouteRow.svelte';

  let { label, rows, doneIds, area, regionName, onback, onclear }: {
    label: string;
    rows: RouteIndexEntry[];
    doneIds: Set<string>;
    area: AreaDef | null;
    regionName: string;
    onback: () => void;
    onclear: () => void;
  } = $props();

  let where = $derived(area ? area.name : regionName);
</script>

{#if area}
  <button type="button" class="back" onclick={onback}>← All of {regionName}</button>
{/if}
{#if rows.length > 0}
  <h2 class="list-head">{label} in {where} · {rows.length}</h2>
  {#each rows as route (route.id)}
    <RouteRow {route} done={doneIds.has(route.id)} lead="grade" />
  {/each}
{:else}
  <p class="empty">No scrambles at this grade in {where}.</p>
  {#if !area}
    <button type="button" class="clear" onclick={onclear}>Show everything</button>
  {/if}
{/if}

<style>
  .back {
    display: inline-flex; align-items: center; padding: 0 0.5rem; margin: 0 0 0.25rem -0.5rem;
    min-height: 2rem; border: none; border-radius: 6px; background: transparent;
    color: inherit; font: inherit; cursor: pointer;
  }
  .back:hover, .back:focus-visible { background: color-mix(in srgb, currentColor 8%, transparent); }
  .list-head {
    margin: 0.75rem 0 0.25rem; font-size: 0.7rem; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.1em; opacity: 0.7;
  }
  .empty { margin: 0.75rem 0 0.25rem; opacity: 0.8; }
  .clear {
    background: none; border: 0; padding: 0.35rem 0.25rem; font: inherit; font-size: 0.85rem;
    color: #6b6258; cursor: pointer; text-decoration: underline; text-underline-offset: 0.15em;
  }
  .clear:hover { color: #2b2620; }
  @media (pointer: coarse) { .back, .clear { min-height: 48px; } }
</style>
