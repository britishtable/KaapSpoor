<script lang="ts">
  /**
   * The list beside the map. On a wide screen an ordinary sidebar; on a phone a sheet over
   * the map that folds to one bar, so the map has the screen until the list is asked for.
   */
  import type { Snippet } from 'svelte';
  let {
    children,
    label = 'the list',
    collapsed = $bindable(false)
  }: { children: Snippet; label?: string; collapsed?: boolean } = $props();
</script>

<aside class="sheet" class:collapsed>
  <!-- Phones only (CSS): the bar that folds and opens the sheet. -->
  <button
    type="button"
    class="bar"
    aria-expanded={!collapsed}
    aria-label="{collapsed ? 'Show' : 'Hide'} {label}"
    onclick={() => (collapsed = !collapsed)}
  >
    <span class="grip" aria-hidden="true"></span>
    <span class="what">{label}</span>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </button>
  <div class="body">{@render children()}</div>
</aside>

<style>
  /* Desktop: an ordinary sidebar column. */
  .sheet {
    overflow-y: auto;
    border-left: 1px solid color-mix(in srgb, currentColor 15%, transparent);
    padding: 0.75rem;
  }
  .bar { display: none; }

  /* Narrow screens: a sheet over the map. CSS only — nothing measures anything. */
  @media (max-width: 48rem) {
    .sheet {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      padding: 0;
      border-left: none;
      border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
      border-radius: 12px 12px 0 0;
      background: Canvas;
      max-height: 55vh;
      box-shadow: 0 -4px 16px rgb(0 0 0 / 0.15);
    }
    .bar {
      flex: none;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      min-height: 48px;
      padding: 0.5rem 0.9rem 0.2rem;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      font-weight: 600;
      text-align: left;
    }
    .grip {
      position: absolute; top: 6px; left: 50%; width: 36px; height: 4px; margin-left: -18px;
      border-radius: 2px; background: color-mix(in srgb, currentColor 28%, transparent);
    }
    .what { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar svg { flex: none; transition: transform 0.15s; }
    .sheet:not(.collapsed) .bar svg { transform: rotate(180deg); }
    .body { overflow-y: auto; padding: 0 0.75rem 0.75rem; }
    .collapsed .body { display: none; }
  }
</style>
