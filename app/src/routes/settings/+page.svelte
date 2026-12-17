<script lang="ts">
  import { get } from 'svelte/store';
  import { base } from '$app/paths';
  import { hikes, routeNotes, viewer, replaceAll } from '$lib/journal/store';
  import { serialize, parse, merge, exportableHikes } from '$lib/journal/io';
  import { NATIVE } from '$lib/native/flag';
  import DownloadedMaps from '$lib/components/DownloadedMaps.svelte';

  let mode = $state<'merge' | 'replace'>('merge');
  let pending = $state<string | null>(null);
  let error = $state<string | null>(null);
  let exportError = $state(false);
  let exporting = $state(false);

  function current() {
    return { hikes: [...get(hikes).values()], routeNotes: [...get(routeNotes).values()] };
  }

  function exportJson(): string {
    return serialize({ hikes: exportableHikes([...get(hikes).values()], get(viewer)), routeNotes: [...get(routeNotes).values()] });
  }

  async function exportData() {
    if (exporting) return;
    exportError = false;
    const json = exportJson();
    if (NATIVE) {
      exporting = true;
      try {
        const { shareExport } = await import('$lib/native/export');
        await shareExport(json);
      } catch {
        exportError = true;
      } finally {
        exporting = false;
      }
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'spoorsny-data.json'; a.click();
    URL.revokeObjectURL(url);
  }

  // The Android recorder's own account of the last two recordings: when it started and stopped,
  // how late each batch of positions came, and the phone's power state. For explaining gaps.
  let logNote = $state<string | null>(null);
  async function shareLog() {
    logNote = null;
    try {
      const { shareRecordingLog } = await import('$lib/native/track-health');
      await shareRecordingLog();
    } catch (e) {
      logNote = (e as { code?: string }).code === 'NO_LOG'
        ? 'There is no recording log yet. Record a track first.'
        : "Couldn't share the recording log. Try again.";
    }
  }

  async function onFile(e: Event) {
    error = null;
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    pending = file ? await file.text() : null;
  }

  async function applyImport() {
    if (!pending) return;
    try {
      const incoming = parse(pending);
      await replaceAll(merge(current(), incoming, mode, get(viewer)));
      pending = null;
    } catch (err) {
      error = (err as Error).message;
    }
  }
</script>

<div class="page">
  <h1>Settings</h1>

  <DownloadedMaps />

  <section>
    <h2>Export</h2>
    <button onclick={exportData} disabled={exporting}>Export my data</button>
    {#if exportError}<p class="error" role="alert">Couldn't export your data. Try again.</p>{/if}
  </section>

  <section>
    <h2>Import</h2>
    <input type="file" accept="application/json" aria-label="Import file" onchange={onFile} />
    <label><input type="radio" bind:group={mode} value="merge" /> Merge</label>
    <label><input type="radio" bind:group={mode} value="replace" /> Replace</label>
    <button onclick={applyImport} disabled={!pending}>Apply import</button>
    {#if error}<p class="error">{error}</p>{/if}
  </section>

  {#if NATIVE}
    <section>
      <h2>Track recording</h2>
      <p class="about">If a recorded track has gaps, the log shows what the phone did during it.</p>
      <button onclick={shareLog}>Share recording log</button>
      {#if logNote}<p class="error" role="alert">{logNote}</p>{/if}
    </section>
  {/if}

  <p><a href="{base}/">Back</a></p>
</div>

<style>
  /* The account page's column and controls: the two pages behind the menu are one kind of page. */
  .page { padding: 1rem 1rem 3rem; max-width: 28rem; margin: 0 auto; }
  h1 { margin: 0.5rem 0 0; }
  h2 { margin: 0; font-size: 1.2rem; }
  section { margin: 1.5rem 0; display: grid; gap: 0.75rem; justify-items: start; }
  button {
    min-height: 48px; padding: 0 1rem; font: inherit; box-sizing: border-box;
    border: 1px solid var(--ks-page-outline); border-radius: 0.4rem;
    background: transparent; color: inherit;
  }
  button:hover:not(:disabled) { background: color-mix(in srgb, currentColor 8%, transparent); }
  button:active:not(:disabled) { background: color-mix(in srgb, currentColor 14%, transparent); }
  button:disabled { opacity: 0.55; }
  input[type='file'] { font: inherit; font-size: 0.9rem; max-width: 100%; }
  input[type='file']::file-selector-button {
    min-height: 48px; margin-right: 0.75rem; padding: 0 1rem; font: inherit;
    border: 1px solid var(--ks-page-outline); border-radius: 0.4rem;
    background: transparent; color: inherit; cursor: pointer;
  }
  label { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; }
  input[type='radio'] { width: 1.25rem; height: 1.25rem; margin: 0; accent-color: #c2410c; }
  a { color: inherit; }
  .error { margin: 0; color: var(--ks-error); }
  .about { margin: 0; font-size: 0.92rem; line-height: 1.4; }
</style>
