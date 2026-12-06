<script lang="ts">
  /**
   * The map's one bar: a menu, the region as a chip, 3D and Layers. It replaces the page
   * header on the map, so the map keeps the screen.
   */
  import { base } from '$app/paths';
  import { REGIONS, currentRegion } from '$lib/map/region';
  import TerrainToggle from './TerrainToggle.svelte';
  import LayersSheet from './LayersSheet.svelte';
  import { emergencyOpen } from '$lib/map/emergency';

  let menu = $state(false);
  let regions = $state(false);
</script>

<div class="bar">
  <div class="left">
    <div class="wrap">
      <button type="button" class="round" aria-label="Menu" aria-expanded={menu} onclick={() => { menu = !menu; regions = false; }}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
      {#if menu}
        <div class="pop" role="menu">
          <button type="button" role="menuitem" class="sos" onclick={() => { emergencyOpen.set(true); menu = false; }}>Emergency</button>
          <a role="menuitem" href="{base}/settings">Settings</a>
          <a role="menuitem" href="{base}/account">Account</a>
        </div>
      {/if}
    </div>
    <div class="wrap">
      <button type="button" class="chip" aria-label="Region: {$currentRegion.label}" aria-expanded={regions} onclick={() => { regions = !regions; menu = false; }}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M2 19 9 7l4 6 3-4 6 10z" fill="currentColor" opacity="0.85" /></svg>
        <span>{$currentRegion.label}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
      </button>
      {#if regions}
        <div class="pop" role="menu" aria-label="Region">
          {#each REGIONS as r (r.id)}
            <button type="button" role="menuitemradio" aria-checked={$currentRegion.id === r.id}
              onclick={() => { currentRegion.set(r); regions = false; }}>{r.label}</button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
  <div class="right">
    <TerrainToggle />
    <LayersSheet />
  </div>
</div>

<style>
  .bar {
    position: absolute; top: calc(8px + env(safe-area-inset-top, 0px)); left: 8px; right: 8px; z-index: 3;
    display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; pointer-events: none;
  }
  .left, .right { display: flex; gap: 8px; align-items: flex-start; pointer-events: auto; }
  .wrap { position: relative; }
  .round, .chip {
    height: 40px; border: 0; background: var(--ks-surface, #fffdf9); color: var(--ks-ink, #22201c);
    box-shadow: 0 2px 10px rgb(20 16 8 / 0.16); font: inherit;
  }
  .round { width: 40px; border-radius: 50%; display: grid; place-items: center; }
  .round[aria-expanded='true'], .chip[aria-expanded='true'] { background: var(--ks-ink, #22201c); color: #fff; }
  .chip {
    display: inline-flex; align-items: center; gap: 0.4rem; padding: 0 0.8rem 0 0.75rem;
    border-radius: 999px; font-size: 0.88rem; font-weight: 600;
  }
  .pop {
    position: absolute; top: 48px; left: 0; min-width: 11rem; padding: 0.35rem;
    display: flex; flex-direction: column; background: var(--ks-surface, #fffdf9);
    border-radius: 14px; box-shadow: 0 8px 28px rgb(20 16 8 / 0.24);
  }
  .pop a, .pop button {
    display: flex; align-items: center; min-height: 44px; padding: 0 0.8rem; border: 0; border-radius: 10px;
    background: none; color: var(--ks-ink, #22201c); font: inherit; font-size: 0.92rem; text-align: left; text-decoration: none;
  }
  .pop .sos { color: #b3261e; font-weight: 700; }
  .pop [aria-checked='true'] { font-weight: 650; background: var(--ks-chip, #f1ece3); }
</style>
