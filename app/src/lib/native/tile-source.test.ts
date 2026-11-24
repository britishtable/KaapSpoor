import { afterEach, describe, expect, it, vi } from 'vitest';
import { WholeFileSource } from './tile-source';

const FILE = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);

function okResponse(body: Uint8Array = FILE, headers: Record<string, string> = {}) {
  return new Response(body.slice(), { status: 200, headers });
}

afterEach(() => vi.unstubAllGlobals());

describe('WholeFileSource', () => {
  it('keys the archive by its url', () => {
    expect(new WholeFileSource('/tiles/a.pmtiles').getKey()).toBe('/tiles/a.pmtiles');
  });

  it('fetches once for concurrent reads, with no Range header', async () => {
    const fetchMock = vi.fn(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const s = new WholeFileSource('/t.pmtiles');
    await Promise.all([s.getBytes(0, 10), s.getBytes(100, 10), s.getBytes(500, 10)]);
    await s.getBytes(900, 10);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit?])[1];
    const headers = new Headers(init?.headers);
    expect(headers.has('range')).toBe(false);
  });

  it('returns the exact bytes at an offset and clamped at the end', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => okResponse()));
    const s = new WholeFileSource('/t.pmtiles');
    const mid = await s.getBytes(300, 5);
    expect(Array.from(new Uint8Array(mid.data))).toEqual(Array.from(FILE.slice(300, 305)));
    expect(mid.data.byteLength).toBe(5);
    const tail = await s.getBytes(990, 100);
    expect(Array.from(new Uint8Array(tail.data))).toEqual(Array.from(FILE.slice(990)));
    expect(tail.data.byteLength).toBe(10);
    expect(mid.etag).toBeUndefined();
  });

  it('retries after a rejected fetch on the next read', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const s = new WholeFileSource('/t.pmtiles');
    await expect(s.getBytes(0, 10)).rejects.toThrow();
    const r = await s.getBytes(0, 10);
    expect(r.data.byteLength).toBe(10);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('treats a non-ok status as a failure and retries', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('nope', { status: 404 }))
      .mockImplementation(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const s = new WholeFileSource('/t.pmtiles');
    await expect(s.getBytes(0, 10)).rejects.toThrow(/404/);
    await expect(s.getBytes(0, 10)).resolves.toBeDefined();
  });

  it('treats a body shorter than the stated length as a failure', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okResponse(FILE.slice(0, 400), { 'Content-Length': '1000' }))
      .mockImplementation(async () => okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const s = new WholeFileSource('/t.pmtiles');
    await expect(s.getBytes(0, 10)).rejects.toThrow(/short/i);
    await expect(s.getBytes(0, 10)).resolves.toBeDefined();
  });

  it('an aborted reader does not poison the shared load for others', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchMock = vi.fn(async (_u: string, init?: RequestInit) => {
      await gate;
      if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      return okResponse();
    });
    vi.stubGlobal('fetch', fetchMock);
    const s = new WholeFileSource('/t.pmtiles');
    const ac = new AbortController();
    const aborted = s.getBytes(0, 10, ac.signal);
    const other = s.getBytes(20, 10);
    ac.abort();
    await expect(aborted).rejects.toThrow();
    release();
    const r = await other;
    expect(Array.from(new Uint8Array(r.data))).toEqual(Array.from(FILE.slice(20, 30)));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
