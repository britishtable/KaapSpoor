<script lang="ts">
  /** The breadcrumb track's controls. MapView owns the recorder; this only shows and asks. */
  import { trackSummary, type TrackPoint } from '$lib/track/track';

  let { recording, points, problem, onstart, onstop, onexport, onclear }: {
    recording: boolean;
    points: TrackPoint[];
    problem: string | null;
    onstart: () => void;
    onstop: () => void;
    onexport: () => void;
    onclear: () => void;
  } = $props();

  let confirming = $state(false);
  let summary = $derived(trackSummary(points));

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
  {#if points.length > 1 && !recording}
    <div class="row">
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
  .row { display: flex; gap: 6px; }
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
