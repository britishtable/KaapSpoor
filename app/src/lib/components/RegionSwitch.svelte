<script lang="ts">
  /** Which standalone map is on screen. Each region is its own map; see region.ts. */
  import { REGIONS, currentRegion } from '$lib/map/region';
</script>

<div class="regions" role="group" aria-label="Map region">
  {#each REGIONS as r (r.id)}
    <button
      type="button"
      aria-pressed={$currentRegion.id === r.id}
      onclick={() => currentRegion.set(r)}>{r.label}</button>
  {/each}
</div>

<style>
  .regions {
    display: inline-flex;
    border-radius: 6px;
    overflow: hidden;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
    background: #fff;
  }
  button {
    font: inherit;
    font-size: 0.85rem;
    padding: 0.55rem 0.8rem;
    min-height: 44px;
    border: 0;
    background: #fff;
    color: #333;
  }
  button + button { border-left: 1px solid #ddd; }
  button[aria-pressed='true'] { background: #2f3b45; color: #fff; }
</style>
