<script lang="ts">
  /**
   * My tracks: the tracks kept on this device, imported from GPX files or saved from a
   * recording. Each can be shown on the map, followed, renamed, exported and deleted.
   */
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import { goto } from '$app/navigation';
  import { NATIVE } from '$lib/native/flag';
  import RouteProfile from '$lib/components/RouteProfile.svelte';
  import { GpxError, parseGpx } from '$lib/tracks/gpx';
  import {
    addTracks, deleteTrack, giveHeights, loadTracks, renameTrack, savedTracks, segmentCoords, setTrackVisible, trackGpx, trackLine
  } from '$lib/tracks/store';
  import { trackRequest } from '$lib/tracks/request';
  import { trackOnMap, trackRegion } from '$lib/tracks/layer';
  import { guidance } from '$lib/map/guidance';
  import { openedTrack } from '$lib/tracks/opened';
  import { terrainReader } from '$lib/tracks/terrain-reader';

  let ready = $state(false);
  let openId = $state<string | null>(null);
  let problem = $state<string | null>(null);
  let note = $state<string | null>(null);
  let busy = $state(false);
  let confirming = $state(false);

  let open = $derived($savedTracks.find((t) => t.id === openId) ?? null);
  // One line for the profile: the segments end to end. A gap shows as a step, not a climb.
  let coords = $derived(open ? open.segments.flatMap(segmentCoords) : []);
  let hasHeights = $derived(open?.ascentM != null);
  // The map is drawn region by region and cannot leave them: a track elsewhere is kept, not shown.
  // Anywhere on the country map, in a region or not.
  let mapped = $derived(open ? trackOnMap(open) : false);

  onMount(async () => {
    await loadTracks().catch(() => {});
    openId = new URLSearchParams(location.search).get('id');
    ready = true;
  });

  // A track that came without heights (a planner's route) gets them from the map's terrain,
  // where the map covers it. Tried when the track is opened; with no signal and no downloaded
  // map it simply stays without, and is tried again next time.
  let { heights = heightsFromMap }: { heights?: (id: string) => Promise<void> } = $props();
  async function heightsFromMap(id: string): Promise<void> {
    const t = $savedTracks.find((x) => x.id === id);
    const region = t ? trackRegion(t) : null;
    if (t && region && t.ascentM === null) await giveHeights(id, terrainReader(region));
  }
  let reading = $state<string | null>(null);
  $effect(() => {
    const id = open?.id;
    if (!id || open?.ascentM != null) return;
    reading = id;
    void heights(id).catch(() => {}).finally(() => { if (reading === id) reading = null; });
  });

  // A file opened from another app (in the Android app): show what became of it, once.
  $effect(() => {
    const o = $openedTrack;
    if (!o) return;
    openedTrack.set(null);
    confirming = false;
    openId = o.id ?? null;
    problem = o.problem ?? null;
    note = o.note ?? null;
  });

  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || busy) return;
    problem = null;
    note = null;
    busy = true;
    try {
      const saved = await addTracks(parseGpx(await file.text(), file.name), 'imported');
      if (saved.length === 1) show(saved[0].id);
      else note = `Imported ${saved.length} tracks.`;
    } catch (err) {
      problem = err instanceof GpxError ? err.message : "Couldn't import that file. Try again.";
    } finally {
      busy = false;
      input.value = '';
    }
  }

  function show(id: string | null) {
    openId = id;
    confirming = false;
    problem = null;
  }

  async function showOnMap() {
    if (!open) return;
    if (!open.visible) await setTrackVisible(open.id, true);
    trackRequest.set({ id: open.id });
    await goto(`${base}/`);
  }

  /** Guidance along the track, on the map where there is one for it. */
  async function follow(reverse: boolean) {
    if (!open) return;
    guidance.set({ kind: 'track', id: open.id, label: open.name, reverse });
    if (mapped) {
      if (!open.visible) await setTrackVisible(open.id, true);
      trackRequest.set({ id: open.id });
    }
    await goto(`${base}/`);
  }

  // The phone's share sheet, loaded in the app only. Kept out of any try block: the bundler
  // leaves code inside one alone, and the website's bundle would then carry the phone's code.
  async function shareOnPhone(name: string, gpx: string, title: string): Promise<boolean> {
    if (NATIVE) {
      const { shareFile } = await import('$lib/native/export');
      await shareFile(name, gpx, title);
      return true;
    }
    return false;
  }

  async function exportGpx() {
    if (!open) return;
    const name = `${open.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'track'}.gpx`;
    const gpx = trackGpx(open);
    try {
      if (await shareOnPhone(name, gpx, open.name)) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }));
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      problem = "Couldn't export the track. Try again.";
    }
  }

  async function remove() {
    if (!open) return;
    if (!confirming) {
      confirming = true;
      setTimeout(() => (confirming = false), 4000);
      return;
    }
    const id = open.id;
    show(null);
    await deleteTrack(id);
  }
</script>

<svelte:head><title>My tracks · Spoorsny</title></svelte:head>

<div class="page">
  {#if open}
    <p class="back"><button type="button" class="plain" onclick={() => show(null)}>‹ All tracks</button></p>
    <input class="name" aria-label="Track name" value={open.name} onchange={(e) => void renameTrack(open!.id, e.currentTarget.value)} />
    <p class="line">{trackLine(open)}</p>
    {#if hasHeights}
      <div class="profile"><RouteProfile {coords} /></div>
      {#if open.heightsFrom === 'map'}<p class="muted">Heights read from the map: the file had none.</p>{/if}
    {:else if reading === open.id}
      <p class="muted">Reading heights from the map…</p>
    {:else}
      <p class="muted">No heights in this track</p>
    {/if}
    {#if open.marks.length}<p class="muted">{open.marks.length} marked {open.marks.length === 1 ? 'spot' : 'spots'}</p>{/if}
    {#if !mapped}
      <p class="muted">This track is outside the country Spoorsny maps, so the map can't show it. It is kept here, and can still be followed and exported.</p>
    {/if}
    <div class="actions">
      {#if mapped}<button type="button" class="go" onclick={() => void showOnMap()}>Show on map</button>{/if}
      <button type="button" onclick={() => void follow(false)}>Follow</button>
      <button type="button" onclick={() => void follow(true)}>Follow in reverse</button>
      <button type="button" onclick={() => void exportGpx()}>Export GPX</button>
      <button type="button" class:danger={confirming} onclick={() => void remove()}>{confirming ? 'Tap again to delete' : 'Delete'}</button>
    </div>
    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
  {:else}
    <h1>My tracks</h1>
    <label class="import" class:busy>
      <input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" aria-label="Import GPX file" onchange={onFile} disabled={busy} />
      <span>{busy ? 'Importing…' : 'Import GPX'}</span>
    </label>
    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
    {#if note}<p class="muted" role="status">{note}</p>{/if}
    {#if ready && $savedTracks.length === 0}
      <p class="empty">Import a GPX file from a watch or another app to see it on the map and follow it. Tracks you record and save are kept here too. They stay on this device.</p>
    {/if}
    <ul>
      {#each $savedTracks as t (t.id)}
        <li>
          <button type="button" class="row" onclick={() => show(t.id)}>
            <span class="tname">{t.name}</span>
            <span class="tline">{trackLine(t)}</span>
          </button>
          <input type="checkbox" role="switch" aria-label="Show {t.name} on the map" checked={t.visible}
            onchange={(e) => void setTrackVisible(t.id, e.currentTarget.checked)} />
        </li>
      {/each}
    </ul>
    <p><a href="{base}/">Back to the map</a></p>
  {/if}
</div>

<style>
  .page { padding: 1rem 1rem 3rem; max-width: 28rem; margin: 0 auto; }
  h1 { margin: 0.5rem 0 1rem; }
  ul { list-style: none; margin: 1rem 0; padding: 0; }
  li { display: flex; align-items: center; gap: 0.5rem; border-top: 1px solid color-mix(in srgb, currentColor 12%, transparent); }
  li:last-child { border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent); }
  .row {
    flex: 1; min-width: 0; display: grid; gap: 0.15rem; text-align: left; padding: 0.7rem 0;
    border: 0; border-radius: 0; background: transparent; min-height: 56px;
  }
  .tname { font-weight: 600; overflow-wrap: anywhere; }
  .tline, .muted, .line { font-size: 0.9rem; color: var(--ks-muted, #6b655c); }
  .line { margin: 0.4rem 0 0.8rem; }
  .muted { margin: 0.4rem 0; }
  input[role='switch'] { width: 1.5rem; height: 1.5rem; margin: 0 0.25rem; accent-color: #c2410c; flex: none; }
  button, .import span {
    min-height: 48px; padding: 0 1rem; font: inherit; box-sizing: border-box; color: inherit;
    border: 1px solid var(--ks-page-outline, color-mix(in srgb, currentColor 30%, transparent)); border-radius: 0.4rem;
    background: transparent;
  }
  .import { display: inline-block; position: relative; }
  .import span { display: inline-flex; align-items: center; font-weight: 600; }
  .import input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; }
  .import:focus-within span { outline: 2px solid #c2410c; outline-offset: 2px; }
  .import.busy span { opacity: 0.55; }
  .plain { border-color: transparent; padding: 0; }
  .back { margin: 0.25rem 0 0.5rem; }
  .name {
    width: 100%; box-sizing: border-box; font: inherit; font-size: 1.35rem; font-weight: 700; color: inherit;
    padding: 0.4rem 0.5rem; margin-left: -0.5rem; background: transparent;
    border: 1px solid transparent; border-radius: 0.4rem;
  }
  .name:hover, .name:focus { border-color: var(--ks-page-outline, color-mix(in srgb, currentColor 30%, transparent)); }
  .profile { margin: 0.5rem 0; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 1rem; }
  .go { background: #c2410c; border-color: #c2410c; color: #fff; font-weight: 600; }
  .danger { border-color: var(--ks-error, #b3261e); color: var(--ks-error, #b3261e); }
  .empty { line-height: 1.45; }
  .error { margin: 0.6rem 0 0; color: var(--ks-error, #b3261e); }
  a { color: inherit; }
</style>
