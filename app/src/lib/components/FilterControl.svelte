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
  .toggle, .clear {
    background: none; border: 0; padding: 0.35rem 0.25rem; font: inherit; font-size: 0.85rem;
    color: #6b6258; cursor: pointer;
  }
  .toggle { text-decoration: underline; text-underline-offset: 0.15em; }
  .toggle[aria-expanded='true'], .toggle:hover, .clear:hover { color: #2b2620; }
  .clear { min-width: 2rem; font-size: 1.1rem; line-height: 1; }
  .choices { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-top: 0.25rem; }
</style>
