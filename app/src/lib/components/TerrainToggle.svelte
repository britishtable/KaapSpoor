<script lang="ts">
  import { terrain3d } from '$lib/map/terrain';
</script>

<button type="button" aria-pressed={$terrain3d} onclick={() => terrain3d.update((on) => !on)}>3D</button>

<style>
  button {
    font: inherit; font-size: 0.85rem; font-weight: 600; padding: 0.55rem 0.8rem; min-height: 44px;
    border: 0; border-radius: 6px; background: #fff; color: #333;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  }
  button[aria-pressed='true'] { background: #2f3b45; color: #fff; }
</style>
