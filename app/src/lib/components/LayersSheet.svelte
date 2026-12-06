<script lang="ts">
  /** On/off for each kind of thing the map can draw. MapView applies the choice to every style it loads. */
  import { LAYER_GROUPS, GROUP_LABELS, layerVisibility, type GroupId } from '$lib/map/layer-groups';

  let open = $state(false);
  const groups = Object.keys(LAYER_GROUPS) as GroupId[];

  function toggle(g: GroupId) {
    layerVisibility.update((v) => ({ ...v, [g]: !v[g] }));
  }
</script>

<div class="layers">
  <button type="button" class="open" aria-expanded={open} onclick={() => (open = !open)}>Layers</button>
  {#if open}
    <fieldset>
      <legend class="visually-hidden">Show on the map</legend>
      {#each groups as g (g)}
        <label>
          <input type="checkbox" checked={$layerVisibility[g]} onchange={() => toggle(g)} />
          {GROUP_LABELS[g]}
        </label>
      {/each}
    </fieldset>
  {/if}
</div>

<style>
  .layers { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .open {
    font: inherit; font-size: 0.85rem; padding: 0.55rem 0.8rem; min-height: 44px;
    border: 0; border-radius: 6px; background: #fff; color: #333;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  }
  .open[aria-expanded='true'] { background: #2f3b45; color: #fff; }
  fieldset {
    margin: 0; border: 0; border-radius: 6px; padding: 0.4rem 0.6rem;
    background: #fff; color: #222; box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
    max-height: 55vh; overflow-y: auto;
  }
  label { display: flex; align-items: center; gap: 0.5rem; min-height: 40px; font-size: 0.9rem; }
  input { width: 20px; height: 20px; }
  .visually-hidden {
    position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
    clip-path: inset(50%); overflow: hidden; white-space: nowrap;
  }
</style>
