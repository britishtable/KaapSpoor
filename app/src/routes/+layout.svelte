<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import { page } from '$app/state';
  import { hydrate } from '$lib/journal/store';
  import { restoreSession } from '$lib/account/session';
  import { startSync } from '$lib/sync/sync';
  import { hydrateOutbox } from '$lib/reports/outbox';
  import { NATIVE } from '$lib/native/flag';
  import ActiveHikeBanner from '$lib/components/ActiveHikeBanner.svelte';
  import UpgradeBanner from '$lib/components/UpgradeBanner.svelte';
  import type { LayoutProps } from './$types';
  let { children }: LayoutProps = $props();
  onMount(() => {
    if (NATIVE) void import('$lib/native/start').then((m) => m.startNative());
    restoreSession();
    // Sync only once the local hikes and queued reports are loaded, so the first run sees them.
    let stop: (() => void) | null = null;
    let gone = false;
    Promise.allSettled([hydrate(), hydrateOutbox()]).then(() => { if (!gone) stop = startSync(); });
    return () => { gone = true; stop?.(); };
  });
</script>

<!-- The map page has its own bar (MapToolbar), so it keeps the whole screen. -->
{#if page.route.id !== '/'}
  <header><a href="{base}/">Spoorsny</a> · <a href="{base}/tracks">My tracks</a> · <a href="{base}/settings">Settings</a> · <a href="{base}/account">Account</a></header>
{/if}
<UpgradeBanner />
<ActiveHikeBanner />
<main>{@render children()}</main>

<style>
  /* The pages' bar: the name first and firm, the two places after it quiet until pointed at. */
  header { padding: 0.75rem 1rem; border-bottom: 1px solid var(--ks-page-line); font-size: 0.92rem; color: var(--ks-page-muted); }
  header a { display: inline-block; padding: 0.35rem 0.15rem; color: var(--ks-page-ink); text-decoration: none; border-radius: 4px; }
  header a:first-child { font-weight: 700; letter-spacing: 0.01em; }
  header a:hover { text-decoration: underline; text-underline-offset: 0.2em; }
  /* body now has a definite height (see app.css), so main's flex-basis
     resolves to a real pixel height rather than content size. That makes
     .split's `height: 100%` on the home page resolve against the viewport
     instead of the sidebar's full content height. But a definite height also
     means main no longer grows to fit tall content, so route/settings pages
     (whose content routinely exceeds the viewport) need their own scroll
     container: overflow-y: auto here is what keeps them fully reachable. */
  main { flex: 1; min-height: 0; overflow-y: auto; padding: 0; max-width: none; }
</style>
