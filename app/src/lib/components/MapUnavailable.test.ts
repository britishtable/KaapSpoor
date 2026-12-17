import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import MapUnavailable from './MapUnavailable.svelte';

it('says why the map is empty and where to fix it', () => {
  render(MapUnavailable, { regionName: 'Cederberg' });
  expect(screen.getByRole('status').textContent).toContain('The detailed map of Cederberg needs signal, or a download in Settings.');
  expect(screen.getByRole('link', { name: 'Downloaded maps' }).getAttribute('href')).toBe('/settings');
});
