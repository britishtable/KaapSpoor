<script lang="ts">
  /**
   * On/off for each kind of thing the map draws, and the legend for it: a sample of the
   * symbol and one line on what it means. MapView applies the choice to every style it loads.
   */
  import { LAYER_GROUPS, GROUP_INFO, layerVisibility, type GroupId, type Section } from '$lib/map/layer-groups';

  let open = $state(false);
  const SECTIONS: Section[] = ['Landmarks', 'Lines', 'Ground'];
  const groups = Object.keys(LAYER_GROUPS) as GroupId[];

  function toggle(g: GroupId) {
    layerVisibility.update((v) => ({ ...v, [g]: !v[g] }));
  }

  /** The legend sample: dot:colour, line:colour, band:colour, text:colour, lines:solid:dashed. */
  function swatch(s: string) {
    const [kind, a, b] = s.split(':');
    return { kind, a, b };
  }
</script>

<div class="layers">
  <button type="button" class="open" aria-expanded={open} onclick={() => (open = !open)}>Layers</button>
  {#if open}
    <div class="sheet">
      {#each SECTIONS as section (section)}
        <section>
          <h2>{section}</h2>
          {#each groups.filter((g) => GROUP_INFO[g].section === section) as g (g)}
            {@const sw = swatch(GROUP_INFO[g].swatch)}
            <label>
              <input
                type="checkbox"
                checked={$layerVisibility[g]}
                onchange={() => toggle(g)}
                aria-labelledby="layer-{g}"
                aria-describedby="layer-{g}-help" />
              <span class="sw {sw.kind}" style="--a:{sw.a};--b:{sw.b ?? sw.a}" aria-hidden="true">{sw.kind === 'text' ? 'Aa' : ''}</span>
              <span class="txt">
                <span class="name" id="layer-{g}">{GROUP_INFO[g].label}</span>
                <span class="help" id="layer-{g}-help">{GROUP_INFO[g].help}</span>
              </span>
            </label>
          {/each}
        </section>
      {/each}
      <button type="button" class="done" onclick={() => (open = false)}>Done</button>
    </div>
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
  .sheet {
    width: min(22rem, calc(100vw - 20px));
    max-height: min(65vh, 34rem); overflow-y: auto; overscroll-behavior: contain;
    background: #fff; color: #222; border-radius: 8px; padding: 0.3rem 0.7rem 0.6rem;
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.25);
  }
  h2 {
    margin: 0.7rem 0 0.2rem; font-size: 0.72rem; font-weight: 600;
    text-transform: uppercase; letter-spacing: 0.08em; color: #777;
  }
  label { display: flex; align-items: flex-start; gap: 0.55rem; padding: 0.35rem 0; }
  input { width: 20px; height: 20px; margin: 0.1rem 0 0; flex: none; }
  .txt { display: flex; flex-direction: column; }
  .name { font-size: 0.9rem; }
  .help { font-size: 0.74rem; color: #666; line-height: 1.3; }
  .sw { flex: none; width: 26px; height: 20px; position: relative; margin-top: 0.05rem; }
  .sw.dot::after {
    content: ''; position: absolute; left: 7px; top: 4px; width: 11px; height: 11px;
    border-radius: 50%; background: var(--a); border: 1.5px solid #fff; box-shadow: 0 0 0 1px #ccc;
  }
  .sw.line::after { content: ''; position: absolute; left: 1px; right: 1px; top: 9px; height: 2px; background: var(--a); }
  .sw.band::after { content: ''; position: absolute; left: 1px; right: 1px; top: 5px; height: 9px; border-radius: 4px; background: var(--a); opacity: 0.55; }
  .sw.lines::before { content: ''; position: absolute; left: 1px; right: 1px; top: 5px; height: 2.5px; background: var(--a); }
  .sw.lines::after {
    content: ''; position: absolute; left: 1px; right: 1px; top: 13px; height: 2.5px;
    background: repeating-linear-gradient(90deg, var(--b) 0 5px, transparent 5px 9px);
  }
  .sw.text { font-size: 0.72rem; font-weight: 600; color: var(--a); text-align: center; line-height: 20px; }
  .done {
    width: 100%; margin-top: 0.6rem; min-height: 44px; border: 0; border-radius: 6px;
    background: #2f3b45; color: #fff; font: inherit; font-size: 0.9rem;
  }
</style>
