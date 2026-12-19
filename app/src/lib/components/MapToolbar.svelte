<script lang="ts">
  /**
   * The map's one bar: a menu, the region as a chip, search, 3D and Layers. It replaces the page
   * header on the map, so the map keeps the screen.
   */
  import { base } from '$app/paths';
  import { tick, untrack } from 'svelte';
  import { get } from 'svelte/store';
  import { REGIONS, currentRegion, regionById } from '$lib/map/region';
  import { goto } from '$app/navigation';
  import { areaState } from '$lib/map/area-state';
  import { purposeState } from '$lib/map/purpose-state';
  import { FULL_RANGE, homeHref, purposeRows, type PurposeState } from '$lib/data/purposes';
  import { setSelected, clearSelection } from '$lib/map/selection';
  import { placeRequest } from '$lib/map/place-request';
  import TerrainToggle from './TerrainToggle.svelte';
  import LayersSheet from './LayersSheet.svelte';
  import SearchBox from './SearchBox.svelte';
  import { routeAndAreaSources, searchCatalog } from '$lib/data/search-sources';
  import type { SearchResult } from '$lib/data/search';
  import { emergencyOpen } from '$lib/map/emergency';
  import { batterySaver, batteryBaseline, drainPerHour } from '$lib/map/power';
  import { sunset, hhmm } from '$lib/map/sun';
  import { livePosition } from '$lib/position/live';
  import { trackState } from '$lib/track/recorder';
  import { forecast, loadSavedForecast, updateForecast, shouldAutoRefresh, connectionType, ageText, upcoming } from '$lib/map/forecast';

  // The saved forecast for the region on screen; refreshed by itself only on Wi-Fi when stale.
  let updating = $state(false);
  let failed = $state(false);
  // Runs on a region change only: it must not read the forecast it writes, or a saved forecast
  // (a new object on every load) would reload forever.
  $effect(() => {
    const r = $currentRegion;
    untrack(() => {
      loadSavedForecast(r.id);
      const f = get(forecast);
      if (shouldAutoRefresh(f?.regionId === r.id ? f.fetchedAt : null, Date.now(), connectionType())) void refresh();
    });
  });
  async function refresh() {
    updating = true;
    failed = !(await updateForecast($currentRegion));
    updating = false;
  }
  const dayName = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });

  // Today's sunset where the hiker is, or at the region's centre.
  let sunsetText = $derived.by(() => {
    const f = $livePosition.fix;
    const b = $currentRegion.focus ?? $currentRegion.bbox;
    const t = sunset(new Date(), f?.lat ?? (b.south + b.north) / 2, f?.lon ?? (b.west + b.east) / 2);
    return t ? `Sunset ${hhmm(t)}` : null;
  });

  // Battery, where the WebView offers it: the level now, and the use per hour since recording
  // began. The starting reading is taken when recording starts and kept on the phone, so it
  // survives the app being closed; a power-bank charge starts it again.
  const BASE_KEY = 'kaapspoor.batteryBaseline';
  let battery = $state<{ level: number; perHour: number | null } | null>(null);
  function savedBase(): { level: number; at: number } | null {
    try {
      return JSON.parse(localStorage.getItem(BASE_KEY) ?? 'null');
    } catch {
      return null;
    }
  }
  async function readBattery() {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
    if (!nav.getBattery) return;
    try {
      const b = await nav.getBattery();
      const now = { level: b.level, at: Date.now() };
      const base = batteryBaseline(savedBase(), $trackState.recording, now);
      try {
        if (base) localStorage.setItem(BASE_KEY, JSON.stringify(base));
        else localStorage.removeItem(BASE_KEY);
      } catch {
        /* measured from now on */
      }
      battery = { level: b.level, perHour: base ? drainPerHour(base, now) : null };
    } catch {
      battery = null;
    }
  }
  // A reading the moment recording starts or stops, not only when the menu opens.
  $effect(() => {
    void $trackState.recording;
    untrack(() => void readBattery());
  });
  $effect(() => {
    if (menu) void readBattery();
  });

  let menu = $state(false);
  let regions = $state(false);

  // Search takes the bar while it is open: one thing to look at.
  let searching = $state(false);
  let sources = $derived(routeAndAreaSources($searchCatalog.entries, $searchCatalog.areas));
  // A pick goes there, in whichever region it is: the same actions the chip, a route row,
  // an area row and a tap on a landmark take.
  async function pick(result: SearchResult) {
    // Search ignores the purpose; picking a route the purpose would hide turns it off. An area,
    // a place or a region keeps it.
    const purpose = get(purposeState);
    const entry = result.kind === 'route' ? get(searchCatalog).entries.find((e) => e.id === result.id) : undefined;
    const next: PurposeState = entry && purposeRows([entry], purpose).length === 0 ? { id: null, grades: FULL_RANGE } : purpose;
    // Whether the address already carries `next`.
    let addressed = next === purpose;
    if (result.regionId !== get(currentRegion).id) {
      // Leave this region's area and route first, while its map is still the one shown: an
      // area of the old region left entered would keep its panel, and send the camera back
      // to it over the new region's map when the old preview closes.
      if (get(areaState).areaId !== null) {
        await goto(homeHref(base, { area: null, purpose: next }), { noScroll: true, keepFocus: true, state: { areaFrom: get(areaState).areaId } });
        addressed = true;
      }
      clearSelection();
      await tick();
      currentRegion.set(regionById(result.regionId));
      // The map drops the old region's selection as it switches; pick after it has.
      await tick();
    }
    if (result.kind === 'route') {
      if (!addressed) {
        const areaId = get(areaState).areaId;
        // Pushes, with `areaFrom`: leaving the purpose for this route is a step Back undoes, and the
        // area's back link still steps back out of the area rather than pushing.
        await goto(homeHref(base, { area: areaId, purpose: next }), { noScroll: true, keepFocus: true, state: { areaFrom: areaId } });
      }
      setSelected(result.id);
    } else if (result.kind === 'area') {
      clearSelection();
      // Already there: nothing to go to, and no second Back step to undo it.
      if (get(areaState).areaId === result.id) return;
      void goto(homeHref(base, { area: result.id, purpose: next }), { noScroll: true, keepFocus: true, state: { areaFrom: get(areaState).areaId } });
    } else if (result.kind === 'place') {
      placeRequest.set({ name: result.name, kind: result.placeKind, lon: result.lon, lat: result.lat, ele: result.ele, regionId: result.regionId });
    }
  }
</script>

<div class="bar">
  <div class="left" class:searching>
    {#if !searching}
    <div class="wrap">
      <button type="button" class="round ks-control ks-hit" aria-label="Menu" aria-expanded={menu} onclick={() => { menu = !menu; regions = false; }}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
      {#if menu}
        <div class="pop" role="menu">
          <button type="button" role="menuitem" class="sos ks-row" onclick={() => { emergencyOpen.set(true); menu = false; }}>Emergency</button>
          <button type="button" class="ks-row" role="menuitemcheckbox" aria-checked={$batterySaver} onclick={() => batterySaver.update((v) => !v)}>
            <span class="tog" class:on={$batterySaver} aria-hidden="true"></span> Battery saver
          </button>
          {#if battery}
            <p class="info">Battery {Math.round(battery.level * 100)}%{battery.perHour != null ? ` · about ${battery.perHour}%/h recording` : ''}</p>
          {/if}
          {#if sunsetText}<p class="info">{sunsetText}</p>{/if}
          <section class="fc" aria-label="Forecast">
            <p class="fch">Forecast at about 1,700 m</p>
            {#if $forecast && $forecast.regionId === $currentRegion.id && $forecast.days.length}
              {#each upcoming($forecast.days) as d (d.date)}
                <p class="fcd"><span class="dn">{dayName(d.date)}</span> {d.tmin}–{d.tmax}° · {d.rainMm} mm{d.rainPct != null ? ` (${d.rainPct}%)` : ''} · wind {d.windKmh}, gusts {d.gustKmh} km/h</p>
              {/each}
              <p class="info">Updated {ageText($forecast.fetchedAt, Date.now())}</p>
              {#if failed}<p class="info">No signal: showing the saved one.</p>{/if}
            {:else}
              <p class="info">{failed ? 'No signal: no forecast saved yet.' : 'No forecast saved yet.'}</p>
            {/if}
            <button type="button" class="upd" onclick={() => void refresh()} disabled={updating}>{updating ? 'Updating…' : 'Update forecast'}</button>
          </section>
          <a class="ks-row" role="menuitem" href="{base}/tracks">My tracks</a>
          <a class="ks-row" role="menuitem" href="{base}/settings">Settings</a>
          <a class="ks-row" role="menuitem" href="{base}/account">Account</a>
        </div>
      {/if}
    </div>
    <div class="wrap">
      <button type="button" class="chip ks-control ks-hit" aria-label="Region: {$currentRegion.label}" aria-expanded={regions} onclick={() => { regions = !regions; menu = false; }}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M2 19 9 7l4 6 3-4 6 10z" fill="currentColor" opacity="0.85" /></svg>
        <span>{$currentRegion.label}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
      </button>
      {#if regions}
        <div class="pop" role="menu" aria-label="Region">
          {#each REGIONS as r (r.id)}
            <button type="button" class="ks-row" role="menuitemradio" aria-checked={$currentRegion.id === r.id}
              onclick={() => { currentRegion.set(r); regions = false; }}>{r.label}</button>
          {/each}
        </div>
      {/if}
    </div>
    {/if}
    <SearchBox {sources} openRegionId={$currentRegion.id} onpick={(r) => void pick(r)}
      onopenchange={(open) => { searching = open; menu = false; regions = false; }} />
  </div>
  {#if !searching}
  <div class="right">
    <TerrainToggle />
    <LayersSheet />
  </div>
  {/if}
</div>

<style>
  .bar {
    position: absolute; top: calc(8px + env(safe-area-inset-top, 0px)); left: 8px; right: 8px; z-index: 3;
    display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; pointer-events: none;
  }
  .left, .right { display: flex; gap: 8px; align-items: flex-start; pointer-events: auto; }
  .left.searching { flex: 1; min-width: 0; }
  .wrap { position: relative; }
  .round, .chip { height: 40px; }
  .round { width: 40px; border-radius: 50%; display: grid; place-items: center; }
  .round[aria-expanded='true'], .chip[aria-expanded='true'] { background: var(--ks-ink, #1b2420); color: #fff; }
  .chip {
    display: inline-flex; align-items: center; gap: 0.4rem; padding: 0 0.8rem 0 0.75rem;
    border-radius: 999px; font-size: 0.88rem; font-weight: 600;
  }
  .pop {
    position: absolute; top: 48px; left: 0; min-width: 11rem; max-width: calc(100vw - 16px); width: max-content; padding: 0.35rem;
    max-height: 75vh; overflow-y: auto;
    display: flex; flex-direction: column; background: var(--ks-surface, #fafaf7);
    border-radius: var(--ks-radius-pop); box-shadow: var(--ks-shadow-pop);
  }
  .pop a, .pop button {
    display: flex; align-items: center; min-height: 44px; padding: 0 0.8rem; border: 0; border-radius: var(--ks-radius-row);
    background: none; color: var(--ks-ink, #1b2420); font: inherit; font-size: 0.92rem; text-align: left; text-decoration: none;
  }
  .pop .sos { color: #b3261e; font-weight: 700; }
  .fc { border-top: 1px solid var(--ks-line); border-bottom: 1px solid var(--ks-line); margin: 0.3rem 0; padding: 0.3rem 0; }
  .fch { margin: 0.2rem 0.8rem 0.1rem; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ks-muted, #5d6862); }
  .fcd { margin: 0; padding: 0.2rem 0.8rem; font-size: 0.8rem; line-height: 1.35; }
  .dn { font-weight: 650; display: inline-block; min-width: 3.6rem; }
  .pop .upd { min-height: 40px; margin: 0.2rem 0.5rem 0.3rem; padding: 0 1rem; justify-content: center; border-radius: 999px; background: var(--ks-chip, #e9ece6); font-size: 0.82rem; font-weight: 600; }
  .pop .upd:hover:not(:disabled), .pop .upd:active:not(:disabled) { background: var(--ks-chip-strong); }
  .pop .upd:disabled { color: var(--ks-muted, #5d6862); }
  .info { margin: 0; padding: 0.35rem 0.8rem; font-size: 0.8rem; color: var(--ks-muted, #5d6862); }
  .tog { width: 30px; height: 18px; border-radius: 999px; background: #d3d9d1; position: relative; margin-right: 0.6rem; flex: none; }
  .tog::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left 150ms; }
  @media (prefers-reduced-motion: reduce) { .tog::after { transition: none; } }
  .tog.on { background: #2f7d4f; }
  .tog.on::after { left: 14px; }
  .pop [aria-checked='true'] { font-weight: 650; background: var(--ks-chip, #e9ece6); }
</style>
