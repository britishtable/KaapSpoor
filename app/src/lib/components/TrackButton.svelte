<script lang="ts">
  /** The breadcrumb track's controls. MapView owns the recorder; this only shows and asks. */
  import { trackSummary, type TrackPoint } from '$lib/track/track';
  import { defaultTrackName } from '$lib/tracks/save-recording';

  let { recording, points, problem, onstart, onstop, onexport, onclear, onsave }: {
    recording: boolean;
    points: TrackPoint[];
    problem: string | null;
    onstart: () => void;
    onstop: () => void;
    onexport: () => void;
    onclear: () => void;
    /** Files the stopped track in My tracks under this name, and empties the recorder. */
    onsave?: (name: string) => Promise<void>;
  } = $props();

  let confirming = $state(false);
  let summary = $derived(trackSummary(points));

  // Saving: a name first, filled in with the day, then the track goes to My tracks.
  let naming = $state(false);
  let name = $state('');
  let saving = $state(false);
  let saveFailed = $state(false);
  function startSave() {
    name = defaultTrackName(points);
    saveFailed = false;
    naming = true;
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving || !onsave) return;
    saving = true;
    saveFailed = false;
    try {
      await onsave(name);
      naming = false;
    } catch {
      saveFailed = true;
    } finally {
      saving = false;
    }
  }

  function clear() {
    if (!confirming) {
      confirming = true;
      setTimeout(() => (confirming = false), 4000);
      return;
    }
    confirming = false;
    onclear();
  }
</script>

<div class="track">
  {#if problem && recording}<p class="problem" role="status">{problem}</p>{/if}
  {#if naming && points.length > 1 && !recording}
    <form class="save ks-control" onsubmit={save}>
      <input aria-label="Track name" bind:value={name} maxlength="80" />
      {#if saveFailed}<p class="problem" role="alert">Couldn't save the track. Try again.</p>{/if}
      <div class="row">
        <button type="button" class="small" onclick={() => (naming = false)}>Cancel</button>
        <button type="submit" class="small go" disabled={saving}>{saving ? 'Saving…' : 'Save track'}</button>
      </div>
    </form>
  {:else if points.length > 1 && !recording}
    <div class="row">
      {#if onsave}<button type="button" class="small ks-control" onclick={startSave}>Save</button>{/if}
      <button type="button" class="small ks-control" onclick={onexport}>Export GPX</button>
      <button type="button" class="small ks-control" class:danger={confirming} onclick={clear}>
        {confirming ? 'Tap again to clear' : 'Clear track'}
      </button>
    </div>
  {/if}
  {#if recording}
    <button type="button" class="rec on ks-control" aria-label="Stop recording ({summary})" onclick={onstop}>
      <span class="dot" aria-hidden="true"></span><span>{summary}</span>
    </button>
  {:else}
    <button type="button" class="rec ks-control" aria-label="Record track" title="Record track" onclick={onstart}>
      <span class="dot" aria-hidden="true"></span>{#if points.length > 1}<span>{summary}</span>{/if}
    </button>
  {/if}
</div>

<style>
  .track { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
  .row { display: flex; gap: 6px; justify-content: flex-end; }
  .save { display: grid; gap: 8px; padding: 10px; border-radius: 14px; width: min(17rem, 80vw); }
  .save input {
    font: inherit; padding: 0.5rem 0.6rem; min-height: 44px; box-sizing: border-box; width: 100%;
    border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 8px; background: transparent; color: inherit;
  }
  .save .small { border: 1px solid color-mix(in srgb, currentColor 30%, transparent); background: transparent; color: inherit; }
  .save .go { background: #c62828; border-color: #c62828; color: #fff; font-weight: 600; }
  .rec {
    min-width: 48px; height: 48px; border-radius: 24px; padding: 0 14px;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    font-size: 0.85rem; font-variant-numeric: tabular-nums;
  }
  .dot { width: 16px; height: 16px; border-radius: 50%; background: #c62828; flex: none; }
  .rec.on .dot { border-radius: 3px; animation: pulse 1.6s ease-in-out infinite; }
  .rec.on { color: #c62828; font-weight: 600; }
  @keyframes pulse { 50% { opacity: 0.45; } }
  @media (prefers-reduced-motion: reduce) { .rec.on .dot { animation: none; } }
  .small {
    font-size: 0.8rem; font-weight: 600; padding: 0 0.9rem; min-height: 44px;
    border-radius: 999px;
  }
  .small.danger, .small.danger:hover, .small.danger:active { background: #c62828; color: #fff; }
  .problem {
    margin: 0; max-width: 16rem; font-size: 0.8rem; line-height: 1.35; padding: 0.5rem 0.7rem;
    /* Its own ink: the note stays light in a dark scheme, where inherited text is white. */
    background: var(--ks-surface, #fffdf9); color: var(--ks-ink, #22201c);
    border-radius: var(--ks-radius-row); box-shadow: var(--ks-shadow-control);
  }
</style>
