import { test, expect, type Page } from '@playwright/test';

// Multi-day hikes: the purpose's list for the region, a hike opened day by day in the preview and on
// the map, the walker's waypoints and warnings, Arangieskop's published figures and sources, the empty
// region, and the chip, Back and a fresh visit leaving it. Real data: both hikes are in the Hex River.
// Selected by role and copy, not class. Every navigation is relative, so the spec runs under both configs.

test.describe.configure({ timeout: 90_000 });

type MapHandle = import('maplibre-gl').Map;
type RegionId = 'cape-town' | 'hex-river';

const TRAVERSE = 'Hex traverse: Fairy Glen to Waaihoek';
const ARANGIESKOP = 'Arangieskop Trail';

async function ready(page: Page, path = '', region: RegionId = 'hex-river'): Promise<void> {
  await page.addInitScript((r) => {
    if (!sessionStorage.getItem('multi-day-spec')) {
      localStorage.setItem('kaapspoor.region', r);
      sessionStorage.setItem('multi-day-spec', '1');
    }
  }, region);
  await page.goto(path);
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
}

/** Waits for the map to settle (idle, or loaded and still on two looks), then runs `fn` against it. */
async function onMap<T, A>(page: Page, fn: (map: MapHandle, arg: A) => T | Promise<T>, arg?: A): Promise<T> {
  return page.evaluate(
    async ({ src, a }) => {
      const map = (document.querySelector('[data-testid="map"]') as HTMLElement & { __maplibreMap: MapHandle }).__maplibreMap;
      if (!map.loaded() || map.isMoving()) {
        await new Promise<void>((resolve) => {
          let still = 0;
          const look = setInterval(() => {
            still = map.loaded() && !map.isMoving() ? still + 1 : 0;
            if (still >= 2) done();
          }, 250);
          const done = () => {
            clearInterval(look);
            resolve();
          };
          map.once('idle', done);
        });
      }
      // eslint-disable-next-line no-new-func
      return new Function('map', 'arg', `return (${src})(map, arg);`)(map, a);
    },
    { src: fn.toString(), a: arg }
  );
}

/** The days the map draws for the open hike, each with how it is drawn. */
const drawnDays = (page: Page) =>
  onMap(page, (map) =>
    map.getSource('hike-days')
      ? map.querySourceFeatures('hike-days').map((f) => `${f.properties?.day}:${f.properties?.emphasis}`).filter((v, i, all) => all.indexOf(v) === i).sort()
      : []
  );

// ---- the page's pieces, by role and copy ---------------------------------------------------
const control = (page: Page) => page.getByRole('button', { name: /^(Everything|Multi-day hikes)$/ });
const chipButton = (page: Page) => page.getByRole('button', { name: 'Leave Multi-day hikes, show everything' });
const listHeading = (page: Page) => page.getByRole('heading', { name: /^Multi-day hikes in / });
const rows = (page: Page) => page.getByTestId('route-link');
const preview = (page: Page) => page.getByLabel('Route preview');
const day = (page: Page, n: number) => preview(page).getByRole('button', { name: new RegExp(`^Day ${n} `) });
const onTheGround = (page: Page) => preview(page).getByRole('heading', { name: 'On the ground' }).locator('xpath=following-sibling::ol[1]');

async function pickMultiDay(page: Page): Promise<void> {
  await control(page).click();
  await page.getByRole('menuitemradio', { name: /^Multi-day hikes/ }).click();
  await expect(page).toHaveURL(/for=multi-day/);
}

async function openTraverse(page: Page): Promise<void> {
  await rows(page).filter({ hasText: TRAVERSE }).click();
  await expect(day(page, 1)).toBeVisible({ timeout: 20_000 });
}

test('picking Multi-day hikes in the Hex River lists both hikes with their days, distance and nights', async ({ page }) => {
  await ready(page);
  await pickMultiDay(page);
  await expect(listHeading(page)).toHaveText('Multi-day hikes in Hex River · 2');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).filter({ hasText: TRAVERSE })).toContainText('4 days · 26.1 km · 3 nights');
  await expect(rows(page).filter({ hasText: ARANGIESKOP })).toContainText('2 days · 9.5 + 11.4 km published · 1 hut');
  await expect(chipButton(page)).toBeVisible();
});

test('the traverse opens day by day: four days in order with their figures and the month it was walked', async ({ page }) => {
  await ready(page, '?for=multi-day');
  await openTraverse(page);
  await expect(preview(page).getByText('4 days · 26.1 km · ↑ 2,462 m · walked December 2026')).toBeVisible();
  const want = [
    ['Thomas Hut car park (Fairy Glen) to Thomas Hut', '5.1 km · ↑ 952 m'],
    ['Thomas Hut to Perry Refuge', '7.9 km · ↑ 882 m'],
    ['Perry Refuge to Hoare Hut', '8.7 km · ↑ 582 m'],
    ['Hoare Hut to Waaihoek car park', '4.3 km · ↑ 46 m']
  ];
  for (const [i, [way, figures]] of want.entries()) {
    await expect(day(page, i + 1)).toContainText(way);
    await expect(day(page, i + 1)).toContainText(figures);
  }
  // Drawn day by day on the map, none chosen yet.
  await expect.poll(() => drawnDays(page), { timeout: 30_000 }).toEqual(['1:none', '2:none', '3:none', '4:none']);
});

test("the walker's warnings are shown as warnings, word for word", async ({ page }) => {
  await ready(page, '?for=multi-day');
  await openTraverse(page);
  const warned = onTheGround(page).getByRole('listitem').filter({ hasText: 'Warning' });
  await expect(warned).toHaveCount(2);
  await expect(warned.first()).toContainText("Don't go here by mistake!");
  await expect(warned.nth(1)).toContainText("Stay at correct altitude here or you won't get right traverse line");
  await expect(onTheGround(page).getByRole('listitem').filter({ hasText: 'Brodie Gully' })).not.toContainText('Warning');
});

test("a night's hut links to its write-up: the card opens on the map", async ({ page }) => {
  await ready(page, '?for=multi-day');
  await openTraverse(page);
  await expect(preview(page).getByText(/^The UCT Mountain and Ski Club's main hut on Zuurberg/)).toBeVisible({ timeout: 20_000 });
  await preview(page).getByRole('button', { name: 'Hoare Hut', exact: true }).click();
  const card = page.getByRole('dialog', { name: 'Hoare Hut' });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card).toContainText('key comes with a permit');
  await expect(card.getByRole('button', { name: 'Navigate here' })).toBeVisible();
});

test('choosing a day marks it chosen, draws it forward and frames it; choosing it again is the whole hike', async ({ page }) => {
  await ready(page, '?for=multi-day');
  await openTraverse(page);
  await expect.poll(() => drawnDays(page), { timeout: 30_000 }).toHaveLength(4);
  await day(page, 3).click();
  await expect(day(page, 3)).toHaveAttribute('aria-pressed', 'true');
  await expect(day(page, 1)).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => drawnDays(page), { timeout: 30_000 }).toEqual(['1:other', '2:other', '3:chosen', '4:other']);
  // Framed: day 3 (Perry Refuge to Hoare Hut, 19.32 to 19.385 E) fills the view, and day 1's car park (19.43 E) is out of it.
  const view = await onMap(page, (map) => map.getBounds().toArray());
  expect(view[0][0]).toBeLessThan(19.325);
  expect(view[1][0]).toBeGreaterThan(19.38);
  expect(view[1][0]).toBeLessThan(19.43);
  await day(page, 3).click();
  await expect(day(page, 3)).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => drawnDays(page), { timeout: 30_000 }).toEqual(['1:none', '2:none', '3:none', '4:none']);
});

test('Arangieskop shows its published day distances with their source, its sources and who to book with', async ({ page }) => {
  await ready(page, '?for=multi-day');
  await rows(page).filter({ hasText: ARANGIESKOP }).click();
  await expect(day(page, 1)).toBeVisible({ timeout: 20_000 });
  await expect(day(page, 1)).toContainText('9.5 km published');
  await expect(day(page, 2)).toContainText('11.4 km published');
  await expect(preview(page)).not.toContainText(/\b(8\.0|9\.2|17\.2|20\.9) km/);
  await expect(preview(page).getByText(/^Day distances as published by/).getByRole('link')).toHaveText('Arangieskop Hiking Trail - Robertson Tourism');
  const sources = preview(page).getByRole('heading', { name: 'Sources' }).locator('xpath=following-sibling::ul[1]');
  await expect(sources.getByRole('link')).toHaveCount(3);
  await expect(preview(page).getByRole('link', { name: 'Langeberg Municipality trail bookings' })).toBeVisible();
});

test("a region with none says so and offers the Hex River, keeping the purpose", async ({ page }) => {
  await ready(page, '?for=multi-day', 'cape-town');
  await expect(page.getByText('No multi-day hikes in Cape Town yet.')).toBeVisible();
  await page.getByRole('button', { name: '2 in Hex River' }).click();
  await expect(listHeading(page)).toHaveText('Multi-day hikes in Hex River · 2', { timeout: 30_000 });
  await expect(page).toHaveURL(/for=multi-day/);
});

test('the picker greys Multi-day hikes in a region with none and offers the Hex River', async ({ page }) => {
  await ready(page, '', 'cape-town');
  await control(page).click();
  await expect(page.getByText('Multi-day hikes - none in Cape Town yet')).toBeVisible();
  await page.getByRole('button', { name: '2 in Hex River' }).click();
  await expect(listHeading(page)).toHaveText('Multi-day hikes in Hex River · 2', { timeout: 30_000 });
});

test("the chip's button and Back each leave the purpose in one step", async ({ page }) => {
  await ready(page);
  await pickMultiDay(page);
  await chipButton(page).click();
  await expect(page).not.toHaveURL(/for=/);
  await expect(chipButton(page)).toHaveCount(0);
  await pickMultiDay(page);
  await page.goBack();
  await expect(page).not.toHaveURL(/for=/);
  await expect(control(page)).toHaveText('Everything');
  await expect(chipButton(page)).toHaveCount(0);
});

test('Multi-day hikes are not remembered: opening the app afresh is Everything', async ({ page }) => {
  await ready(page, '?for=multi-day');
  await expect(chipButton(page)).toBeVisible();
  await page.goto('');
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
  await expect(control(page)).toHaveText('Everything');
  await expect(chipButton(page)).toHaveCount(0);
});

test("the hike's page lists its days and huts too, with no measured total that contradicts them", async ({ page }) => {
  await page.goto('route/osm-14139322');
  await expect(page.getByRole('heading', { level: 1, name: ARANGIESKOP })).toBeVisible();
  await expect(page.getByText('9.5 km published · ↑ ≈1,245 m')).toBeVisible();
  await expect(page.getByText(/^The overnight hut of the two-day Arangieskop Hiking Trail/)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('main')).not.toContainText(/\b(8\.0|9\.2|17\.2) km/);
});

test('under the purpose, each hike draws whole and named from the opening zoom, and a tap on its line opens it', async ({ page }) => {
  await ready(page);
  await pickMultiDay(page);
  const overview = () =>
    onMap(page, async (map) => {
      const data = (await (map.getSource('hike-all') as unknown as { getData(): Promise<GeoJSON.FeatureCollection> }).getData());
      return [...new Set(data.features.map((f) => String(f.properties?.name)))].sort();
    });
  await expect.poll(overview, { timeout: 30_000 }).toEqual([ARANGIESKOP, TRAVERSE].sort());
  const p = await pointOn(page, 'hike-all-line');
  expect(p, 'a hike line in view at the opening zoom').not.toBeNull();
  await page.mouse.click(p!.x, p!.y);
  await expect(preview(page).getByRole('heading', { level: 2 })).toHaveText(new RegExp(`^(${TRAVERSE}|${ARANGIESKOP})$`), { timeout: 20_000 });
  await expect(day(page, 1)).toBeVisible();
  // Open, the hike draws day by day, and the overview steps aside.
  await expect.poll(overview, { timeout: 15_000 }).toEqual([]);
});

// ---- taps on an open hike, with no purpose on: the Hex network's routes share its ground ----------

/** A screen point (page pixels) on one of the open hike's layers, where `under` is drawn too if given. */
async function pointOn(page: Page, layer: string, under: string[] = []): Promise<{ x: number; y: number } | null> {
  const at = await onMap(
    page,
    (map, a: { layer: string; under: string[] }) => {
      const layers = a.under.filter((l) => map.getLayer(l));
      const c = map.getCanvas().getBoundingClientRect();
      const inView = (p: { x: number; y: number }) => p.x > 40 && p.y > 120 && p.x < c.width - 60 && p.y < c.height - 80;
      for (const f of map.queryRenderedFeatures(undefined, { layers: [a.layer] })) {
        const g = f.geometry;
        const coords = g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : [];
        for (let i = 0; i < coords.length; i += Math.max(1, Math.floor(coords.length / 60))) {
          const p = map.project(coords[i] as [number, number]);
          if (!inView(p)) continue;
          const here = map.queryRenderedFeatures([p.x, p.y], { layers: [a.layer] }).length > 0;
          // Clear of anything else that answers a tap first: a landmark, a pin, another of the hike's marks.
          const others = map.getStyle().layers.map((l) => l.id)
            .filter((id) => id !== a.layer && /^(pois-|peaks|landmark-places|pins|explore|waypoints|hike-(warning|night|waypoint)$)/.test(id));
          const box: [[number, number], [number, number]] = [[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]];
          if (a.layer.endsWith('-line') && map.queryRenderedFeatures(box, { layers: others }).length) continue;
          const below = !layers.length || map.queryRenderedFeatures([p.x, p.y], { layers }).length > 0;
          if (here && below) return { x: c.left + p.x, y: c.top + p.y };
        }
      }
      return null;
    },
    { layer, under }
  );
  return at;
}

const TRAILS = ['area-trails-faint', 'area-trails-faint-approx', 'area-trails', 'area-trails-approx'];

async function openTraverseEverything(page: Page): Promise<void> {
  await ready(page);
  // A phone's sheet starts folded: open it to reach the list.
  const bar = page.getByRole('button', { name: 'Show Routes' });
  if (await bar.isVisible()) await bar.click();
  await page.getByTestId('route-link').filter({ hasText: TRAVERSE }).click();
  await expect(day(page, 1)).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => drawnDays(page), { timeout: 30_000 }).toHaveLength(4);
}

test('with no purpose on, a tapped day line answers with its day, and the hike stays open over the trail under it', async ({ page }) => {
  await openTraverseEverything(page);
  const p = await pointOn(page, 'hike-day-line', TRAILS);
  expect(p, 'a day line over a network trail').not.toBeNull();
  await page.mouse.click(p!.x, p!.y);
  await expect(page.getByRole('dialog', { name: /^Day \d: / })).toBeVisible({ timeout: 10_000 });
  await expect(preview(page).getByRole('heading', { name: TRAVERSE })).toBeVisible();
  await expect(day(page, 1)).toBeVisible();
});

test("a tapped night mark opens its hut's card with Navigate here, and a warning its words", async ({ page }) => {
  await openTraverseEverything(page);
  const night = await pointOn(page, 'hike-night');
  expect(night).not.toBeNull();
  await page.mouse.click(night!.x, night!.y);
  const hut = page.getByRole('dialog', { name: /^(Thomas Hut|Perry Refuge|Hoare Hut)$/ });
  await expect(hut).toBeVisible({ timeout: 10_000 });
  await expect(hut.getByRole('button', { name: 'Navigate here' })).toBeVisible();
  await expect(preview(page).getByRole('heading', { name: TRAVERSE })).toBeVisible();
  await hut.getByRole('button', { name: 'Close' }).click();
  const warning = await pointOn(page, 'hike-warning');
  expect(warning).not.toBeNull();
  await page.mouse.click(warning!.x, warning!.y);
  const card = page.getByRole('dialog', { name: /^(Don't go here by mistake!|Stay at correct altitude here or you won't get right traverse line)$/ });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText('Marked as a warning');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('folded, the chip is on the map and tappable, and the bar names the purpose and its count', async ({ page }) => {
    await ready(page, '?for=multi-day');
    await expect(page.getByRole('button', { name: /^Show Multi-day hikes · 2/ })).toBeVisible();
    await expect(chipButton(page)).toBeVisible();
    await chipButton(page).tap();
    await expect(page).not.toHaveURL(/for=/);
    await expect(chipButton(page)).toHaveCount(0);
  });

  test('a tapped day line opens its card, which stays up, and the hike stays open', async ({ page }) => {
    await openTraverseEverything(page);
    const p = await pointOn(page, 'hike-day-line', TRAILS);
    expect(p, 'a day line over a network trail').not.toBeNull();
    await page.touchscreen.tap(p!.x, p!.y);
    const card = page.getByRole('dialog', { name: /^Day \d: / });
    await expect(card).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1500);
    await expect(card).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Show|Hide) Hex traverse/ })).toBeVisible();
  });
});
