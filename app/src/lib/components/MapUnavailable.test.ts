import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import MapUnavailable from './MapUnavailable.svelte';

it('says why the map is empty and where to fix it', () => {
  render(MapUnavailable, { regionName: 'Cederberg' });
  expect(screen.getByRole('status').textContent).toContain('No signal, and the Cederberg map is not on this phone.');
  expect(screen.getByRole('link', { name: 'Downloaded maps' }).getAttribute('href')).toBe('/settings');
});
