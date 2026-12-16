<script lang="ts">
  /**
   * The panel's two filters behind one word, so the panel is not a row of controls nobody is
   * using. Closed, it still says what is filtered: a filter forgotten is a list that looks
   * wrong. Finding a route by name is the map's search, not this.
   */
  import type { FilterOptions } from '../data/filter';
  let { value = $bindable() }: { value: FilterOptions } = $props();
  let open = $state(false);

  const STATUS = { all: null, done: 'Done', todo: 'To do' } as const;
  const LOCATED = { all: null, mapped: 'Mapped', unmapped: 'Unmapped' } as const;
  let chosen = $derived([STATUS[value.status], LOCATED[value.located]].filter(Boolean));

  function clear() {
    value.status = 'all';
    value.located = 'all';
  }
</script>

<div class="filter">
  <div class="line">
    <button type="button" class="toggle" aria-expanded={open} onclick={() => (open = !open)}>
      {chosen.length ? `Filter: ${chosen.join(', ')}` : 'Filter'}
    </button>
    {#if chosen.length}
      <button type="button" class="clear" aria-label="Clear filter" onclick={clear}>×</button>
    {/if}
  </div>
  {#if open}
    <div class="choices">
      <select bind:value={value.status} aria-label="Done status">
        <option value="all">All</option>
        <option value="todo">To do</option>
        <option value="done">Done</option>
      </select>
      <select bind:value={value.located} aria-label="Location">
        <option value="all">All</option>
        <option value="mapped">Mapped</option>
        <option value="unmapped">Unmapped</option>
      </select>
    </div>
  {/if}
</div>

<style>
  .filter { margin-bottom: 0.5rem; }
  .line { display: flex; align-items: center; gap: 0.25rem; }
  /* Muted on either canvas: the panel is dark in a dark scheme, where a fixed brown vanished. */
  .toggle, .clear {
    background: none; border: 0; border-radius: 8px; min-height: 36px; padding: 0 var(--ks-inset, 0.5rem);
    font: inherit; font-size: 0.85rem; color: var(--ks-page-muted); cursor: pointer;
  }
  .toggle { text-decoration: underline; text-underline-offset: 0.2em; text-decoration-thickness: 1px; }
  .toggle[aria-expanded='true'], .toggle:hover, .clear:hover { color: inherit; }
  .clear { min-width: 36px; font-size: 1.15rem; line-height: 1; }
  .clear:hover, .clear:active { background: color-mix(in srgb, currentColor 8%, transparent); }
  .choices { display: flex; gap: 0.5rem; flex-wrap: wrap; margin: 0.25rem 0 0.5rem; padding-inline: var(--ks-inset, 0.5rem); }
  /* The two choices as the rest of the panel is drawn, not as the browser's stock boxes. */
  select {
    appearance: none; min-height: 36px; padding: 0 2rem 0 0.8rem;
    border: 0; border-radius: 999px; box-shadow: inset 0 0 0 1px var(--ks-page-outline);
    background: transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6' fill='none' stroke='%238a8378' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 0.65rem center / 0.9rem;
    color: inherit; font: inherit; font-size: 0.85rem;
  }
  select:hover { background-color: color-mix(in srgb, currentColor 6%, transparent); }
  /* In the phone's sheet, closed, the filter sits at the right of the line the way back is on,
     not on a line of its own. Open, it takes its own lines again, as its choices need them. */
  @media (max-width: 48rem) {
    :global(aside.sheet) .filter:not(:has(.toggle[aria-expanded='true'])):has(+ :global(.back)),
    :global(aside.sheet) .filter:not(:has(.toggle[aria-expanded='true'])):has(+ :global(.panel)) { float: right; margin: 0; }
    :global(aside.sheet) .filter .line { min-height: 48px; }
  }
  @media (pointer: coarse) {
    .toggle, .clear, select { min-height: 44px; }
    .clear { min-width: 44px; }
  }
</style>
