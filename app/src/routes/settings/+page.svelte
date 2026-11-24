<script lang="ts">
  import { get } from 'svelte/store';
  import { base } from '$app/paths';
  import { hikes, routeNotes, viewer, replaceAll } from '$lib/journal/store';
  import { serialize, parse, merge, exportableHikes } from '$lib/journal/io';
  import { NATIVE } from '$lib/native/flag';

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
    a.href = url; a.download = 'kaapspoor-data.json'; a.click();
    URL.revokeObjectURL(url);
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

  <p><a href="{base}/">Back</a></p>
</div>

<style>
  .page { padding: 1rem; max-width: 60rem; margin: 0 auto; }
  section { margin: 1.5rem 0; }
  button { min-height: 48px; padding: 0 1rem; }
  .error { color: var(--ks-error); }
</style>
