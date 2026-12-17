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
  <h2 class="list-head">{label} in {where} <span class="n">· {rows.length}</span></h2>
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
    display: inline-flex; align-items: center; min-height: 48px; padding: 0 var(--ks-inset, 0.5rem);
    margin: 0 0 0.25rem; border: none; border-radius: 8px; background: transparent;
    color: inherit; font: inherit;
  }
  .back:focus-visible { background: color-mix(in srgb, currentColor 8%, transparent); }
  @media (hover: hover) { .back:hover { background: color-mix(in srgb, currentColor 8%, transparent); } }
  .back:active { background: color-mix(in srgb, currentColor 14%, transparent); }
  /* A title in sentence case, not the small capitals of the other lists' headings: this list is
     the whole of what the reader asked for. */
  .list-head {
    margin: 6px 0 4px; padding-inline: var(--ks-inset, 0.5rem);
    font-size: 0.95rem; font-weight: 700; line-height: 1.3;
  }
  .n { font-weight: 400; color: var(--ks-page-muted); font-variant-numeric: tabular-nums; }
  /* In the phone's sheet the bar above is this title already: kept for a screen reader, unseen. */
  @media (max-width: 48rem) {
    :global(aside.sheet) .list-head {
      position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden;
      clip-path: inset(50%); white-space: nowrap;
    }
  }
  .empty { margin: 0.5rem 0 0.75rem; padding-inline: var(--ks-inset, 0.5rem); }
  .clear {
    display: inline-flex; align-items: center; min-height: 48px; margin-left: var(--ks-inset, 0.5rem); padding: 0 1rem;
    border: 0; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--ks-page-outline);
    background: transparent; color: inherit; font: inherit; font-weight: 600;
  }
  @media (hover: hover) { .clear:hover { background: color-mix(in srgb, currentColor 8%, transparent); } }
  .clear:active { background: color-mix(in srgb, currentColor 14%, transparent); }
</style>
