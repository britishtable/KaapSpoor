<script lang="ts">
  /** The home map's "where am I". MapView owns the watch and the camera; this only says and asks. */
  import { NATIVE } from '$lib/native/flag';
  import type { Region } from '$lib/map/region';
  import type { PositionProblem } from '$lib/position/source';

  let { on, following, problem, elsewhere, ontoggle, onswitch }: {
    on: boolean;
    following: boolean;
    problem: PositionProblem | null;
    /** The region the fix is in, when that is not the one on screen. */
    elsewhere: Region | null;
    ontoggle: () => void;
    onswitch: (r: Region) => void;
  } = $props();

  const PROBLEMS: Record<PositionProblem, string> = {
    denied: NATIVE
      ? "Location is off for KaapSpoor. Turn it on in your phone's settings."
      : "Location is off for this site. Turn it on in your browser's settings.",
    approximate: "Only your approximate location is allowed. Allow precise location in your phone's settings.",
    off: 'Location is off on this phone. Turn it on in Settings.',
    unavailable: "Couldn't get your location just now. Still trying.",
    insecure: 'Location needs a secure (https) page.'
  };

  let label = $derived(!on ? 'Show where I am' : following ? 'Stop showing where I am' : 'Centre on me');
</script>

<div class="locate">
  {#if on && elsewhere}
    <button type="button" class="switch" onclick={() => onswitch(elsewhere!)}>You're in {elsewhere.label} — switch?</button>
  {/if}
  {#if on && problem}<p class="problem" role="status">{PROBLEMS[problem]}</p>{/if}
  <button type="button" class="me" class:on aria-pressed={on} aria-label={label} title={label} onclick={ontoggle}>
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M12 1v3M12 20v3M1 12h3M20 12h3" stroke="currentColor" stroke-width="2" />
    </svg>
  </button>
</div>

<style>
  .locate { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
  .me {
    width: 48px; height: 48px; border-radius: 50%; border: 0;
    background: #fff; color: #444; box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
    display: grid; place-items: center;
  }
  .me.on { color: #1d4ed8; }
  .switch {
    font: inherit; font-size: 0.85rem; padding: 0.55rem 0.8rem; min-height: 44px;
    border: 0; border-radius: 6px; background: #1d4ed8; color: #fff;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
  }
  .problem {
    margin: 0; max-width: 16rem; font-size: 0.8rem; padding: 0.4rem 0.6rem;
    background: #fff; border-radius: 6px; box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  }
</style>
