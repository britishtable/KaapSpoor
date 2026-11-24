import { describe, it, expect, vi } from 'vitest';
import { load } from './[id]/+page';

const route = { id: 'r1' };

function run(fetch: typeof globalThis.fetch) {
  // Only params and fetch are used by the load.
  return load({ params: { id: 'r1' }, fetch } as unknown as Parameters<typeof load>[0]);
}

describe('the route page load', () => {
  it('fetches the route json and returns it as { route }', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(route)));
    expect(await run(fetch)).toEqual({ route });
    expect(fetch).toHaveBeenCalledWith('/data/routes/r1.json');
  });

  it('throws a 404 when the route is not there', async () => {
    const fetch = vi.fn(async () => new Response('nope', { status: 404 }));
    await expect(run(fetch)).rejects.toMatchObject({ status: 404 });
  });
});
