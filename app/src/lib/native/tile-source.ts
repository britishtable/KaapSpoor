import type { RangeResponse, Source } from 'pmtiles';

/**
 * A PMTiles archive read whole, once, and served from memory.
 *
 * The Android WebView's local server mishandles Range: it starts the body at
 * the offset but never stops it at the end, so every ranged read of a bundled
 * archive comes back as "offset to end of file" and pmtiles fails. A plain GET
 * is correct, so this fetches the file once with no Range header and slices it.
 *
 * Concurrent readers share the one request. A failed load is forgotten, so the
 * next read tries again. The load has its own lifetime: one reader's abort
 * rejects only that reader.
 */
export class WholeFileSource implements Source {
  private loading: Promise<ArrayBuffer> | undefined;

  /** `key` is what the style's pmtiles:// URL names; `url`, where the bytes are (default: the key). */
  constructor(
    private readonly url: string,
    private readonly key: string = url
  ) {}

  /** Drops the loaded archive; the next read loads it again. */
  evict(): void {
    this.loading = undefined;
  }

  getKey(): string {
    return this.key;
  }

  private load(): Promise<ArrayBuffer> {
    if (!this.loading) {
      const attempt = (async () => {
        const res = await fetch(this.url);
        if (!res.ok) throw new Error(`Tile archive ${this.url}: HTTP ${res.status}`);
        const body = await res.arrayBuffer();
        const stated = Number(res.headers.get('Content-Length'));
        if (stated > 0 && body.byteLength !== stated) {
          throw new Error(`Tile archive ${this.url}: short body, ${body.byteLength} of ${stated} bytes`);
        }
        return body;
      })();
      this.loading = attempt;
      attempt.catch(() => {
        if (this.loading === attempt) this.loading = undefined;
      });
    }
    return this.loading;
  }

  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const whole = await this.race(this.load(), signal);
    return { data: whole.slice(offset, offset + length) };
  }

  private race<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return p;
    if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      signal.addEventListener('abort', onAbort, { once: true });
      p.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
    });
  }
}
