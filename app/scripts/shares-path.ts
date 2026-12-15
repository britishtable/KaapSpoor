/**
 * Routes that are different outings but walk much of the same ground: each says so on the other's page.
 * The pairs are confirmed by hand in data/route-shares-path.json, after measuring how much of each line
 * lies on the other; nothing is inferred here.
 */
export interface SharesPath { id: string; title: string }

export function withSharedPaths<T extends { id: string; title: string; sharesPath?: SharesPath[] }>(
  routes: T[],
  pairs: [string, string][]
): void {
  const byId = new Map(routes.map((r) => [r.id, r]));
  const get = (id: string): T => {
    const r = byId.get(id);
    if (!r) throw new Error(`route-shares-path.json names a route that does not exist: ${id}`);
    return r;
  };
  for (const [a, b] of pairs) {
    const [ra, rb] = [get(a), get(b)];
    (ra.sharesPath ??= []).push({ id: rb.id, title: rb.title });
    (rb.sharesPath ??= []).push({ id: ra.id, title: ra.title });
  }
}
