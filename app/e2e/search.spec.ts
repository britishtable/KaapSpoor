import { test, expect, type Page } from '@playwright/test';

// The map's search (docs/superpowers/specs/2026-12-15-search-design.md): one button on the
// toolbar, finding routes, places, areas and regions in every region, and going to the pick.
// Every navigation is relative, so the spec runs under both configs' base paths.

test.describe.configure({ timeout: 90_000 });

type MapHandle = import('maplibre-gl').Map;

async function ready(page: Page, path = ''): Promise<void> {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('search-spec')) {
      localStorage.setItem('kaapspoor.region', 'cape-town');
      sessionStorage.setItem('search-spec', '1');
    }
  });
  await page.goto(path);
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
}

const centre = (page: Page) =>
  page.evaluate(() => {
    const map = (document.querySelector('[data-testid="map"]') as HTMLElement & { __maplibreMap: MapHandle }).__maplibreMap;
    const c = map.getCenter();
    return { lng: c.lng, lat: c.lat, zoom: map.getZoom() };
  });

async function searchFor(page: Page, text: string) {
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search' }).fill(text);
}
const option = (page: Page, name: string | RegExp) => page.getByRole('option', { name });
const chip = (page: Page, region: string) => page.getByRole('button', { name: `Region: ${region}` });

test('the panel has no search box; the map has one Search button', async ({ page }) => {
  await ready(page);
  await expect(page.getByLabel('Search routes')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveCount(0);
});

test('picking a route previews it and closes the search', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'kasteelspoort path');
  await option(page, /Kasteelspoort path \(KP\)/).click();
  await expect(page.getByLabel('Route preview').getByRole('heading', { name: 'Kasteelspoort path (KP)' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveCount(0);
  await expect(chip(page, 'Cape Town')).toBeVisible();
});

test("a route listed under the guide's title is found by its OpenStreetMap name", async ({ page }) => {
  await ready(page);
  await searchFor(page, "lion's head summit");
  await expect(option(page, /Lions Head 360 route/)).toBeVisible();
});

test('picking an area goes into it', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'atlantic');
  await option(page, /Atlantic \(West\)/).click();
  await expect(page).toHaveURL(/area=table-mountain--atlantic-west/);
  await expect(page.getByRole('heading', { name: 'Atlantic (West)' })).toBeVisible();
});

test('picking a place in the other region switches region, goes there and opens its card', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'thomas hut');
  await expect(option(page, /^Thomas Hut/)).toContainText('Hex River');
  await option(page, /^Thomas Hut/).click();
  await expect(chip(page, 'Hex River')).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Thomas Hut/ })).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(async () => { const c = await centre(page); return Math.max(Math.abs(c.lng - 19.40529), Math.abs(c.lat - -33.54942)); }, { timeout: 30_000 })
    .toBeLessThan(0.01);
});

test('picking a place in this region opens its card where it is', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'mcsa table mountain hut');
  await option(page, /^MCSA Table Mountain Hut/).click();
  await expect(page.getByRole('dialog', { name: /MCSA Table Mountain Hut/ })).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(async () => { const c = await centre(page); return Math.max(Math.abs(c.lng - 18.39846), Math.abs(c.lat - -33.97265)); }, { timeout: 30_000 })
    .toBeLessThan(0.01);
});

test('picking a route in the other region switches region and previews it', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'pells hut waaihoek');
  await option(page, /^Pells Hut . Waaihoek Peak/).click();
  await expect(chip(page, 'Hex River')).toBeVisible();
  await expect(page.getByLabel('Route preview').getByRole('heading', { name: /Pells Hut . Waaihoek Peak/ })).toBeVisible({ timeout: 30_000 });
});

test('picking an area from the other region switches back and goes in', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => localStorage.setItem('kaapspoor.region', 'hex-river'));
  await page.reload();
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
  await expect(chip(page, 'Hex River')).toBeVisible();
  await searchFor(page, 'silvermine');
  await option(page, /Silvermine/).first().click();
  await expect(chip(page, 'Cape Town')).toBeVisible();
  await expect(page).toHaveURL(/area=peninsula--silvermine/);
});

test('picking a region switches to it', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'hex');
  await page.getByRole('option', { name: 'Hex River Region', exact: true }).click();
  await expect(chip(page, 'Hex River')).toBeVisible();
});

test('nothing found says so; Escape closes', async ({ page }) => {
  await ready(page);
  await searchFor(page, 'zzzz');
  await expect(page.getByText("Nothing found for 'zzzz'")).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveCount(0);
  await expect(chip(page, 'Cape Town')).toBeVisible();
});

test('/ opens search from the keyboard', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('/');
  const field = page.getByRole('combobox', { name: 'Search' });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('the button is there, and the field and list stay inside the screen', async ({ page }) => {
    await ready(page);
    const button = page.getByRole('button', { name: 'Search', exact: true });
    await expect(button).toBeVisible();
    const b = (await button.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(390);
    await button.tap();
    await page.getByRole('combobox', { name: 'Search' }).fill('ravine');
    const list = page.getByRole('listbox', { name: 'Search results' });
    await expect(list).toBeVisible();
    const l = (await list.boundingBox())!;
    expect(l.x).toBeGreaterThanOrEqual(0);
    expect(l.x + l.width).toBeLessThanOrEqual(390);
    await expect(page.getByRole('button', { name: 'Close search' })).toBeVisible();
  });
});
