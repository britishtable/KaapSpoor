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
      <button type="button" class="small" onclick={onexport}>Export GPX</button>
      <button type="button" class="small" class:danger={confirming} onclick={clear}>
        {confirming ? 'Tap again to clear' : 'Clear track'}
      </button>
    </div>
  {/if}
  {#if recording}
    <button type="button" class="rec on" aria-label="Stop recording ({summary})" onclick={onstop}>
      <span class="dot" aria-hidden="true"></span><span>{summary}</span>
    </button>
  {:else}
    <button type="button" class="rec" aria-label="Record track" title="Record track" onclick={onstart}>
      <span class="dot" aria-hidden="true"></span>{#if points.length > 1}<span>{summary}</span>{/if}
    </button>
  {/if}
</div>

<style>
  .track { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
  .row { display: flex; gap: 6px; }
  .rec {
    min-width: 48px; height: 48px; border-radius: 24px; border: 0; padding: 0 14px;
    background: #fff; color: #333; box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
    display: flex; align-items: center; justify-content: center; gap: 8px;
    font: inherit; font-size: 0.85rem; font-variant-numeric: tabular-nums;
  }
  .dot { width: 16px; height: 16px; border-radius: 50%; background: #c62828; flex: none; }
  .rec.on .dot { border-radius: 3px; animation: pulse 1.6s ease-in-out infinite; }
  .rec.on { color: #c62828; font-weight: 600; }
  @keyframes pulse { 50% { opacity: 0.45; } }
  @media (prefers-reduced-motion: reduce) { .rec.on .dot { animation: none; } }
  .small {
    font: inherit; font-size: 0.8rem; padding: 0.45rem 0.7rem; min-height: 40px; border: 0;
    border-radius: 6px; background: #fff; color: #333; box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  }
  .small.danger { background: #c62828; color: #fff; }
  .problem {
    margin: 0; max-width: 16rem; font-size: 0.8rem; padding: 0.4rem 0.6rem;
    background: #fff; border-radius: 6px; box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  }
</style>
