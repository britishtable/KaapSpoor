<script lang="ts">
  /** Which scramble grades to show: five buttons, the pressed ones are the range. */
  import { toggleGrade } from '../data/purposes';
  import type { GradeRange } from '../data/grade';

  let { value, stepUp, onchange }: {
    value: GradeRange;
    stepUp: GradeRange | null;
    onchange: (r: GradeRange) => void;
  } = $props();

  const GRADES = [1, 2, 3, 4, 5];
  let showStepUp = $derived(stepUp !== null && (stepUp.lo !== value.lo || stepUp.hi !== value.hi));
</script>

<div class="range">
  <div class="grades" role="group" aria-label="Grade">
    {#each GRADES as n (n)}
      <button type="button" class="grade" aria-pressed={n >= value.lo && n <= value.hi} onclick={() => onchange(toggleGrade(value, n))}>{n}</button>
    {/each}
  </div>
  {#if showStepUp && stepUp}
    <button type="button" class="step" onclick={() => onchange(stepUp)}>A step up</button>
  {/if}
</div>

<style>
  .range { display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 0.5rem; }
  .grades { display: flex; gap: 0.25rem; }
  .grade, .step {
    background: none; border: 0; padding: 0.35rem 0.5rem; font: inherit; font-size: 0.85rem;
    color: #6b6258; cursor: pointer; border-radius: 4px; min-width: 2rem;
  }
  .grade { font-variant-numeric: tabular-nums; }
  /* CanvasText, not a fixed dark ink: a pressed grade must read in dark mode too. */
  .grade[aria-pressed='true'] { color: CanvasText; background: color-mix(in srgb, currentColor 14%, transparent); }
  .grade:hover, .step:hover { color: CanvasText; }
  .step { text-decoration: underline; text-underline-offset: 0.15em; }
  @media (pointer: coarse) { .grade, .step { min-height: 44px; min-width: 44px; } }
</style>
