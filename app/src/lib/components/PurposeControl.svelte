<script lang="ts">
  /**
   * What the reader came for, behind one word. Closed, it still says what the map is tuned to.
   * A purpose with nothing in the open region stays listed but disabled, and points to the
   * nearest region that has some rather than vanishing.
   */
  import { PURPOSES, EVERYTHING, type PurposeId } from '../data/purposes';

  let { value, counts, elsewhere, regionName, onchoose, onregion }: {
    value: PurposeId | null;
    /** Count of matches in the open region, per purpose. */
    counts: Record<PurposeId, number>;
    /** For a purpose with none here: the nearest other region that has some. */
    elsewhere: Partial<Record<PurposeId, { regionId: string; regionName: string; count: number }>>;
    regionName: string;
    onchoose: (id: PurposeId | null) => void;
    onregion: (regionId: string, id: PurposeId) => void;
  } = $props();

  let open = $state(false);
  let label = $derived(PURPOSES.find((p) => p.id === value)?.label ?? EVERYTHING.label);

  function choose(id: PurposeId | null) {
    open = false;
    onchoose(id);
  }
</script>

<div class="purpose" role="presentation" onkeydown={(e) => { if (e.key === 'Escape') open = false; }}>
  <button type="button" class="toggle" aria-expanded={open} onclick={() => (open = !open)}>{label}</button>
  {#if open}
    <div class="menu">
      <h2 class="head">What are you here for?</h2>
      <div role="menu" aria-label="What are you here for?">
        <button type="button" role="menuitemradio" aria-checked={value === null} class="item" onclick={() => choose(null)}>
          <span class="label">{EVERYTHING.label}</span>
          <span class="blurb">{EVERYTHING.blurb}</span>
        </button>
        {#each PURPOSES as p (p.id)}
          {@const count = counts[p.id] ?? 0}
          {@const there = elsewhere[p.id]}
          {#if count > 0}
            <button type="button" role="menuitemradio" aria-checked={value === p.id} class="item" onclick={() => choose(p.id)}>
              <span class="label">{p.label}</span>
              <span class="blurb">{p.blurb}</span>
              <span class="count">{count}</span>
            </button>
          {:else}
            <div class="none">
              <div role="menuitemradio" aria-checked={value === p.id} aria-disabled="true" class="item disabled">
                <span class="label">{p.label} - none in {regionName} yet</span>
              </div>
              {#if there}
                <button type="button" class="region" onclick={() => { open = false; onregion(there.regionId, p.id); }}>
                  {there.count} in {there.regionName}
                </button>
              {/if}
            </div>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .purpose { margin-bottom: 0.5rem; }
  .toggle, .region {
    background: none; border: 0; padding: 0.35rem 0.25rem; font: inherit; font-size: 0.85rem;
    color: #6b6258; cursor: pointer; text-decoration: underline; text-underline-offset: 0.15em;
  }
  .toggle[aria-expanded='true'], .toggle:hover, .region:hover { color: #2b2620; }
  .menu { margin-top: 0.25rem; }
  .head {
    margin: 0.5rem 0 0.25rem; font-size: 0.7rem; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.1em; opacity: 0.7;
  }
  .item {
    display: flex; gap: 0.5rem; align-items: baseline; width: 100%; text-align: left;
    padding: 0.35rem 0.5rem; border: 0; border-radius: 4px; background: transparent;
    color: inherit; font: inherit; font-size: 0.9rem; cursor: pointer;
  }
  button.item:hover, button.item:focus-visible { background: color-mix(in srgb, currentColor 8%, transparent); }
  .item[aria-checked='true'] { background: color-mix(in srgb, currentColor 16%, transparent); }
  .blurb { flex: 1; opacity: 0.7; font-size: 0.85em; }
  .count { font-variant-numeric: tabular-nums; opacity: 0.7; font-size: 0.85em; }
  .disabled { opacity: 0.5; cursor: default; }
  .none { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.5rem; }
  .none .item { width: auto; }
  @media (pointer: coarse) {
    .toggle, .region, .item { min-height: 44px; }
    .item { align-items: center; }
  }
</style>
