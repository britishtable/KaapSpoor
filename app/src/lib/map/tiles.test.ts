import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildStyle } from './style';

// NATIVE is a build-time constant; the native branch is exercised here by
// forcing the flag on for this file only.
vi.mock('$lib/native/flag', () => ({ NATIVE: true }));

afterEach(() => vi.unstubAllGlobals());

describe('createTileProtocol (native)', () => {
  it('has a source for each of the style\'s own pmtiles URLs, under the exact key', async () => {
    const { createTileProtocol } = await import('./tiles');
    const protocol = createTileProtocol();
    const style = buildStyle('selfhosted', '');
    const urls = Object.values(style.sources)
      .map((s) => ('url' in s ? s.url : undefined))
      .filter((u): u is string => !!u && u.startsWith('pmtiles://'));
    expect(urls).toHaveLength(3);
    for (const u of urls) {
      const key = u.substring('pmtiles://'.length);
      expect(protocol.get(key), key).toBeDefined();
      expect(protocol.get(key)!.source.constructor.name).toBe('WholeFileSource');
    }
  });

  it('shares one set of sources between protocols', async () => {
    const { createTileProtocol } = await import('./tiles');
    const key = '/tiles/trails-cape-town.pmtiles';
    expect(createTileProtocol().get(key)).toBe(createTileProtocol().get(key));
  });

  it('serves tiles through the sources without any Range request', async () => {
    const fetchMock = vi.fn(async () => new Response('x', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const { createTileProtocol } = await import('./tiles');
    const protocol = createTileProtocol();
    const url = buildStyle('selfhosted', '').sources.trails as { url: string };
    await protocol
      .tilev4({ url: url.url, type: 'json' } as never, new AbortController())
      .catch(() => {});
    for (const call of fetchMock.mock.calls as unknown as [string, RequestInit?][]) {
      expect(new Headers(call[1]?.headers).has('range')).toBe(false);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
