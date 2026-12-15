import { test, expect } from '@playwright/test';

const D = process.env.KS_SHOTS;

// A third region: its hiking areas come from the guide's Winelands chapter, one level deeper than Cape Town's.
test('the Cape Winelands open on their hiking areas, and Jonkershoek lists guide and map routes together', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kaapspoor.region', 'cape-winelands'));
  await page.goto('');
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Hiking areas' })).toBeVisible();
  for (const name of ['Jonkershoek', 'Helderberg', 'Franschhoek', 'Du Toits Kloof']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible();
  }
  // No Cape Town or Cederberg route has come along.
  await expect(page.getByRole('button', { name: /^Silvermine/ })).toHaveCount(0);
  if (D) { await page.waitForTimeout(4000); await page.screenshot({ path: `${D}/wl-areas.png` }); }

  await page.getByRole('button', { name: /^Jonkershoek/ }).click();
  await expect(page).toHaveURL(/\?area=cape-country--winelands--jonkershoek$/);
  await expect(page.getByTestId('route-link').filter({ hasText: 'Victoria Peak' })).toBeVisible();
  await expect(page.getByTestId('route-link').filter({ hasText: 'Panorama Trail' })).toBeVisible();
  if (D) { await page.waitForTimeout(4000); await page.screenshot({ path: `${D}/wl-jonkershoek.png` }); }
});
