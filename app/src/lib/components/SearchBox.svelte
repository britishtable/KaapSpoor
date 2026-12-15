<script lang="ts">
  /**
   * The map's search: one button until asked, then a field with what it finds in groups.
   * It finds routes, described places, areas and regions in every region (search.ts) and
   * hands the pick to its owner; it goes nowhere itself.
   * See docs/superpowers/specs/2026-12-15-search-design.md.
   */
  import { tick } from 'svelte';
  import { base } from '$app/paths';
  import { search, type SearchResult, type SearchSources } from '$lib/data/search';
  import { loadPlaces as loadPlaceFiles } from '$lib/data/search-sources';

  let {
    sources,
    openRegionId,
    onpick,
    onopenchange = () => {},
    loadPlaces = () => loadPlaceFiles(fetch, base)
  }: {
    sources: Omit<SearchSources, 'places'>;
    openRegionId: string;
    onpick: (result: SearchResult) => void;
    onopenchange?: (open: boolean) => void;
    loadPlaces?: () => Promise<SearchSources['places']>;
  } = $props();

  const SHOWN = 6;
  const HEADING = { area: 'Areas', route: 'Routes', place: 'Places', region: 'Regions' } as const;

  let open = $state(false);
  let text = $state('');
  let field = $state<HTMLInputElement | null>(null);
  let places = $state.raw<SearchSources['places']>([]);
  let placesAsked = false;
  let expanded = $state<Record<string, boolean>>({});
  let active = $state(-1);

  let groups = $derived(
    search(text, { ...sources, places }, openRegionId).map((g) => ({
      kind: g.kind,
      shown: expanded[g.kind] ? g.results : g.results.slice(0, SHOWN),
      more: expanded[g.kind] ? 0 : Math.max(0, g.results.length - SHOWN)
    }))
  );
  let options = $derived(groups.flatMap((g) => g.shown));
  let asked = $derived(text.trim() !== '');

  async function show() {
    if (open) return;
    open = true;
    onopenchange(true);
    if (!placesAsked) {
      placesAsked = true;
      // The places are a bonus: with none, routes, areas and regions still search.
      loadPlaces().then((p) => (places = p), () => (placesAsked = false));
    }
    await tick();
    field?.focus();
  }

  function close() {
    if (!open) return;
    open = false;
    text = '';
    expanded = {};
    active = -1;
    onopenchange(false);
  }

  function pick(result: SearchResult) {
    close();
    onpick(result);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!options.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      active = active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length;
      document.getElementById(`search-option-${active}`)?.scrollIntoView?.({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      const result = options[active] ?? options[0];
      if (result) {
        e.preventDefault();
        pick(result);
      }
    }
  }

  // "/" opens search from anywhere, unless it is being typed into something.
  function onwindowkey(e: KeyboardEvent) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || open) return;
    const t = e.target as HTMLElement | null;
    if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
    e.preventDefault();
    void show();
  }
</script>

<svelte:window onkeydown={onwindowkey} />

{#if !open}
  <button type="button" class="round" aria-label="Search" onclick={() => void show()}>
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="m15 15 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
  </button>
{:else}
  <div class="search">
    <div class="field">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2" />
        <path d="m15 15 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
      <input
        bind:this={field}
        bind:value={text}
        oninput={() => { active = -1; expanded = {}; }}
        {onkeydown}
        type="text"
        role="combobox"
        aria-label="Search"
        aria-expanded={asked}
        aria-controls="search-results"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `search-option-${active}` : undefined}
        placeholder="Search routes, places, areas"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="search"
      />
      <button type="button" class="close" aria-label="Close search" onclick={close}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
    </div>
    {#if asked}
      <div class="results">
        {#if options.length}
          <div id="search-results" role="listbox" aria-label="Search results">
            {#each groups as group (group.kind)}
              <div class="head" role="presentation">{HEADING[group.kind]}</div>
              {#each group.shown as result (result.kind + ('id' in result ? result.id : `${result.name}@${result.lon},${result.lat}`))}
                {@const i = options.indexOf(result)}
                <!-- svelte-ignore a11y_click_events_have_key_events (the field's arrow keys and Enter drive the list) -->
                <div
                  id="search-option-{i}"
                  role="option"
                  tabindex="-1"
                  aria-selected={i === active}
                  class:active={i === active}
                  onclick={() => pick(result)}
                  onpointermove={() => (active = i)}
                >
                  <span class="name">{result.name}</span>
                  {#if result.detail}<span class="detail">{result.detail}</span>{/if}
                </div>
              {/each}
              {#if group.more}
                <button type="button" class="more" onclick={() => { expanded = { ...expanded, [group.kind]: true }; field?.focus(); }}>
                  + {group.more} more {HEADING[group.kind].toLowerCase()}
                </button>
              {/if}
            {/each}
          </div>
        {:else}
          <p class="none">Nothing found for '{text.trim()}'</p>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .round {
    width: 40px; height: 40px; border: 0; border-radius: 50%; display: grid; place-items: center;
    background: var(--ks-surface, #fffdf9); color: var(--ks-ink, #22201c);
    box-shadow: 0 2px 10px rgb(20 16 8 / 0.16); font: inherit;
  }
  .search { position: relative; flex: 1; min-width: 0; max-width: 30rem; }
  .field {
    display: flex; align-items: center; gap: 0.5rem; height: 40px; padding: 0 0.25rem 0 0.8rem;
    border-radius: 999px; background: var(--ks-surface, #fffdf9); color: var(--ks-ink, #22201c);
    box-shadow: 0 2px 10px rgb(20 16 8 / 0.16);
  }
  .field svg { flex: none; }
  input {
    flex: 1; min-width: 0; height: 100%; border: 0; background: none; color: inherit;
    font: inherit; font-size: 1rem; outline: none;
  }
  .field:focus-within { box-shadow: 0 2px 10px rgb(20 16 8 / 0.16), 0 0 0 2px var(--ks-ink, #22201c); }
  .close {
    flex: none; width: 36px; height: 36px; border: 0; border-radius: 50%; background: none; color: inherit;
    display: grid; place-items: center;
  }
  .results {
    position: absolute; top: 48px; left: 0; right: 0; max-height: min(60vh, 28rem); overflow-y: auto;
    padding: 0.35rem; background: var(--ks-surface, #fffdf9); border-radius: 14px;
    box-shadow: 0 8px 28px rgb(20 16 8 / 0.24);
  }
  .head {
    margin: 0.45rem 0.7rem 0.15rem; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--ks-muted, #6b655c);
  }
  [role='option'] {
    display: flex; flex-direction: column; justify-content: center; min-height: 44px; padding: 0.3rem 0.7rem;
    border-radius: 10px; cursor: pointer;
  }
  [role='option'].active { background: #f0e9dd; }
  .name { font-size: 0.95rem; font-weight: 600; overflow-wrap: anywhere; }
  .detail { font-size: 0.8rem; color: var(--ks-muted, #6b655c); }
  .more {
    display: block; width: 100%; min-height: 40px; padding: 0 0.7rem; border: 0; border-radius: 10px;
    background: none; color: var(--ks-muted, #6b655c); font: inherit; font-size: 0.85rem; text-align: left;
  }
  .more:hover { color: var(--ks-ink, #22201c); }
  .none { margin: 0.6rem 0.7rem; font-size: 0.9rem; color: var(--ks-muted, #6b655c); }
</style>
