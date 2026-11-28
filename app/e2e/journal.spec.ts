import { test, expect } from '@playwright/test';

test('a done-toggle persists across reload', async ({ page }) => {
  // Route rows are an area's since the area map: the opening panel lists
  // areas. Enter one, as a reader does, to have rows to open.
  await page.goto('?area=table-mountain--atlantic-west');
  // Wait for hydration before clicking the row. A route row is a real <a href>,
  // and only the Svelte handler suppresses its navigation -- so a click landing
  // before hydration follows the link straight to the route page instead of
  // previewing, and the preview link this test then looks for never appears.
  // (That degradation is correct for a user; it just makes the next step
  // conditional, which a test should not have to be.) data-map-ready is the
  // signal the rest of the suite already uses.
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({
    timeout: 15_000
  });

  // open the first route in the area's list (not a nav link like "KaapSpoor" or "Settings")
  await page.getByTestId('route-link').first().click();
  // Since Phase 4c a row click previews the route in the panel rather than
  // navigating. The journal controls live on the full route page, which the
  // preview's own link is now the way to reach: same intent as before, one step
  // longer, and it exercises the path a user actually takes.
  await page.getByRole('link', { name: /full route/i }).click();
  const done = page.getByLabel(/mark done/i);
  await done.check();
  // The checkbox is controlled by a Svelte store that persists to IndexedDB
  // asynchronously; the DOM can briefly reflect "checked" before the write
  // resolves. Wait for the settled, post-write state before reloading.
  await expect(done).toBeChecked();
  await page.reload();
  await expect(page.getByLabel(/mark done/i)).toBeChecked();
});
