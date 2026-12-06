import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildStyle } from './style';
import { regionById } from './region';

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

  it('shares the sources, not the PMTiles, between protocols', async () => {
    const { createTileProtocol } = await import('./tiles');
    const key = '/tiles/trails-cape-town.pmtiles';
    const a = createTileProtocol().get(key)!;
    const b = createTileProtocol().get(key)!;
    expect(a).not.toBe(b);
    expect(a.source).toBe(b.source);
  });

  // A minimal valid archive: a v3 header and a root directory of zero entries.
  const archive = () => {
    const b = new Uint8Array(128);
    const v = new DataView(b.buffer);
    v.setUint16(0, 0x4d50, true);
    v.setUint8(7, 3);
    v.setBigUint64(8, 127n, true);
    v.setBigUint64(16, 1n, true);
    v.setUint8(97, 1);
    v.setInt32(110, 100000000, true);
    v.setInt32(114, 100000000, true);
    return b;
  };
  const jsonRequest = (protocol: { tilev4: (...a: never[]) => Promise<unknown> }) => {
    const { url } = buildStyle('selfhosted', '').sources.trails as { url: string };
    return protocol.tilev4({ url, type: 'json' } as never, new AbortController() as never);
  };

  it('serves a read through the sources with no Range request', async () => {
    const fetchMock = vi.fn(async () => new Response(archive(), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { createTileProtocol } = await import('./tiles');
    await jsonRequest(createTileProtocol());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit?])[1];
    expect(new Headers(init?.headers).has('range')).toBe(false);
  });

  it('recovers on the next map after a failed first load', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(async () => new Response(archive(), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { createTileProtocol } = await import('./tiles');
    await expect(jsonRequest(createTileProtocol())).rejects.toThrow();
    await expect(jsonRequest(createTileProtocol())).resolves.toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('makes no further fetch for a second protocol once a load has succeeded', async () => {
    const fetchMock = vi.fn(async () => new Response(archive(), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { createTileProtocol } = await import('./tiles');
    await jsonRequest(createTileProtocol());
    await jsonRequest(createTileProtocol());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("registers every region's archives but fetches none until a map reads one", async () => {
    const fetchMock = vi.fn(async () => new Response(archive(), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { createTileProtocol } = await import('./tiles');
    const protocol = createTileProtocol();
    expect(protocol.get('/tiles/trails-hex-river.pmtiles')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
    const { url } = buildStyle('selfhosted', '', regionById('hex-river')).sources.trails as { url: string };
    await protocol.tilev4({ url, type: 'json' } as never, new AbortController() as never);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('/tiles/trails-hex-river.pmtiles');
  });

  it("releases a region's archives, so leaving it frees their memory", async () => {
    const fetchMock = vi.fn(async () => new Response(archive(), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { createTileProtocol, releaseRegion } = await import('./tiles');
    await jsonRequest(createTileProtocol());
    releaseRegion('cape-town');
    await jsonRequest(createTileProtocol());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('serves a downloaded pack under its key from its file URL, on maps already open', async () => {
    const fetchMock = vi.fn(async () => new Response(archive(), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.resetModules();
    const { createTileProtocol, registerArchive } = await import('./tiles');
    const protocol = createTileProtocol();
    registerArchive('/packs/satellite-hex-river.pmtiles', 'https://localhost/_capacitor_file_/data/sat.pmtiles');
    expect(protocol.get('/packs/satellite-hex-river.pmtiles')).toBeDefined();
    await protocol.tilev4({ url: 'pmtiles:///packs/satellite-hex-river.pmtiles', type: 'json' } as never, new AbortController() as never);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('https://localhost/_capacitor_file_/data/sat.pmtiles');
  });
});
