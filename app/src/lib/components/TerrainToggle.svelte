<script lang="ts">
  import { terrain3d } from '$lib/map/terrain';
</script>

<button type="button" class="tool" aria-label="3D" title="3D terrain" aria-pressed={$terrain3d} onclick={() => terrain3d.update((on) => !on)}>
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M3 18 9 8l4 6 3-4 5 8z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" />
  </svg>
  <span class="lbl" aria-hidden="true">3D</span>
</button>

<style>
  .tool {
    height: 40px; min-width: 40px; padding: 0 0.7rem; border: 0; border-radius: 999px;
    display: inline-flex; align-items: center; gap: 0.3rem;
    background: var(--ks-surface, #fffdf9); color: var(--ks-ink, #22201c);
    box-shadow: 0 2px 10px rgb(20 16 8 / 0.16); font: inherit; font-size: 0.8rem; font-weight: 650;
  }
  .tool[aria-pressed='true'] { background: var(--ks-ink, #22201c); color: #fff; }
</style>
