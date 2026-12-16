<script lang="ts">
  /** The card a tap on the map opens, docked at the bottom of the map. */
  import { infoCard, closeCard } from '$lib/map/info-card';
  import { miniProfile } from '$lib/map/mini-profile';

  // The note being typed, until saved; a new card starts from its own value.
  let draft = $state<string | null>(null);
  $effect(() => {
    void $infoCard;
    draft = null;
  });
</script>

{#if $infoCard}
  {@const c = $infoCard}
  <div class="card" role="dialog" aria-label={c.title}>
    <div class="head">
      {#if c.grade}
        <div class="rp-grade" role="img"
          aria-label={c.grade.stars ? `Grade ${c.grade.level}, ${c.grade.stars} ${c.grade.stars === 1 ? 'star' : 'stars'}` : `Grade ${c.grade.level}`}>
          <span class="rp-level">{c.grade.level}</span>
          {#if c.grade.stars}<span class="rp-stars">{'★'.repeat(c.grade.stars)}</span>{/if}
        </div>
      {/if}
      <div class="titles">
        <h2>{c.title}</h2>
        {#if c.sub}<p class="sub">{c.sub}</p>{/if}
      </div>
      <button type="button" class="close" aria-label="Close" onclick={closeCard}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
      </button>
    </div>
    <div class="body">
      {#if c.profile && c.profile.points.length > 1}
        {@const mp = miniProfile(c.profile.points, 300, 56, c.profile.markerM)}
        <svg class="prof" viewBox="0 0 300 56" preserveAspectRatio="none" role="img"
          aria-label="Height profile: {mp.bottom.toLocaleString('en-US')} to {mp.top.toLocaleString('en-US')} m">
          <path d={mp.area} fill="#f28c28" opacity="0.22" />
          <path d={mp.line} fill="none" stroke="#c2410c" stroke-width="1.6" vector-effect="non-scaling-stroke" />
          {#if mp.marker}<circle cx={mp.marker.x} cy={mp.marker.y} r="4" fill="#1d4ed8" stroke="#fff" stroke-width="1.5" />{/if}
        </svg>
        <p class="range">{mp.bottom.toLocaleString('en-US')}–{mp.top.toLocaleString('en-US')} m</p>
      {/if}
      {#if c.text}<p class="text">{c.text}</p>{/if}
      {#if c.edit}
        {@const ed = c.edit}
        <form class="edit" onsubmit={(e) => { e.preventDefault(); ed.save(draft ?? ed.value); }}>
          <textarea aria-label="Note" rows="2" placeholder={ed.placeholder} value={ed.value}
            oninput={(e) => (draft = (e.currentTarget as HTMLTextAreaElement).value)}></textarea>
          <button type="submit" class="act primary">Save note</button>
        </form>
      {/if}
      {#each c.lines ?? [] as l, i (i)}
        <p class="line {l.tone ?? ''}">{l.text}</p>
      {/each}
      {#if c.sources?.length}
        <p class="src">From
          {#each c.sources as s, i (s.url)}
            <a href={s.url} target="_blank" rel="noopener" title={s.title}>{s.host}</a>{i < c.sources.length - 1 ? ', ' : ''}
          {/each}
        </p>
      {/if}
      {#if c.link || c.actions?.length}
        <div class="acts">
          {#if c.link}<a class="go" href={c.link.href}>{c.link.label} <span aria-hidden="true">→</span></a>{/if}
          {#each c.actions ?? [] as a (a.label)}
            <button type="button" class="act {a.tone ?? ''}" onclick={a.run}>{a.label}</button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .card {
    position: absolute; left: 8px; right: 8px; bottom: 8px; z-index: 4;
    max-width: 30rem; margin: 0 auto; max-height: 45%;
    display: flex; flex-direction: column;
    background: var(--ks-surface, #fffdf9); color: var(--ks-ink, #22201c);
    border-radius: var(--ks-radius-card); box-shadow: var(--ks-shadow-pop);
    animation: rise 160ms ease-out;
  }
  @keyframes rise { from { transform: translateY(12px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
  .head { display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.85rem 0.6rem 0.2rem 1rem; }
  .titles { flex: 1; min-width: 0; }
  .rp-grade {
    flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center;
    min-width: 2.4rem; padding-right: 0.7rem; margin-right: 0.1rem; border-right: 1px solid rgb(36 31 26 / 0.16);
  }
  .rp-level { font-size: 1.45rem; font-weight: 500; line-height: 1; font-variant-numeric: tabular-nums; }
  .rp-stars { color: var(--ks-accent, #c1663f); font-size: 0.55rem; letter-spacing: 0.06em; margin-top: 0.25rem; }
  h2 { margin: 0; font-size: 1.05rem; font-weight: 650; line-height: 1.25; }
  .sub { margin: 0.1rem 0 0; font-size: 0.8rem; color: var(--ks-muted, #6b655c); }
  .close {
    flex: none; width: 40px; height: 40px; border: 0; border-radius: 50%;
    background: var(--ks-chip, #f1ece3); color: #4a453d; display: grid; place-items: center;
  }
  .close:hover, .close:active, .act:not(.primary):hover, .act:not(.primary):active { background: var(--ks-chip-strong); }
  .body { overflow-y: auto; overscroll-behavior: contain; padding: 0.2rem 1rem 0.9rem; }
  .prof { display: block; width: 100%; height: 56px; margin-top: 0.4rem; }
  .range { margin: 0.1rem 0 0; font-size: 0.72rem; color: var(--ks-muted, #6b655c); text-align: right; }
  .text { margin: 0.35rem 0 0; font-size: 0.9rem; line-height: 1.45; }
  .line { margin: 0.4rem 0 0; font-size: 0.84rem; line-height: 1.4; }
  .line.water { color: #1f5f8b; }
  .line.muted { color: var(--ks-muted, #6b655c); }
  .line.warn { color: #9a3412; }
  .src { margin: 0.55rem 0 0; font-size: 0.74rem; color: var(--ks-muted, #6b655c); }
  .src a { color: var(--ks-link, #2f6f9f); }
  .edit { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.5rem; align-items: flex-start; }
  .edit textarea {
    width: 100%; box-sizing: border-box; font: inherit; font-size: 0.9rem; padding: 0.5rem 0.6rem;
    border: 1px solid #cfc6b8; border-radius: var(--ks-radius-row); background: #fff; color: inherit; resize: vertical;
  }
  .acts { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; }
  .act {
    min-height: 40px; padding: 0 0.95rem; border: 0; border-radius: 999px; font: inherit; font-size: 0.85rem;
    font-weight: 600; background: var(--ks-chip, #f1ece3); color: var(--ks-ink, #22201c);
  }
  .act.primary { background: var(--ks-ink, #22201c); color: #fff; }
  .act.danger { color: #9a3412; }
  .go {
    display: inline-flex; align-items: center; gap: 0.4rem; min-height: 40px;
    /* The accent a shade deeper: white on --ks-accent itself is 4:1, under AA for text this size. */
    padding: 0 0.9rem; border-radius: 999px; background: var(--ks-accent-fill, #aa5a37); color: #fff;
    text-decoration: none; font-size: 0.85rem; font-weight: 600;
  }
</style>
