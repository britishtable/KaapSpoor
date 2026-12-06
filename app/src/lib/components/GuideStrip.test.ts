import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import GuideStrip from './GuideStrip.svelte';
import { guidance } from '$lib/map/guidance';

beforeEach(() => guidance.set(null));

describe('GuideStrip', () => {
  it('is hidden with nothing to guide to', () => {
    render(GuideStrip, { fix: null, mapBearing: 0 });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says how far and which way to the target', () => {
    guidance.set({ kind: 'point', name: 'Buffelshoekpiek', lon: 19.4054, lat: -33.4806 });
    render(GuideStrip, { fix: { lon: 19.3849, lat: -33.496, accuracy: 8, at: 0 }, mapBearing: 0 });
    const s = screen.getByRole('status');
    expect(s.textContent).toContain('Buffelshoekpiek');
    expect(s.textContent).toContain('2.6 km');
    expect(s.textContent).toMatch(/4\d° true NE/);
  });

  it('turns its arrow with the map', () => {
    guidance.set({ kind: 'point', name: 'X', lon: 19.4, lat: -33.4 });
    render(GuideStrip, { fix: { lon: 19.4, lat: -33.5, accuracy: 8, at: 0 }, mapBearing: 30 });
    expect(screen.getByTestId('guide-arrow').getAttribute('style')).toContain('rotate(-30deg)');
  });

  it('waits for a fix', () => {
    guidance.set({ kind: 'point', name: 'X', lon: 19.4, lat: -33.4 });
    render(GuideStrip, { fix: null, mapBearing: 0 });
    expect(screen.getByRole('status').textContent).toContain('Waiting for your position');
  });

  it('stops', async () => {
    guidance.set({ kind: 'point', name: 'X', lon: 19.4, lat: -33.4 });
    render(GuideStrip, { fix: null, mapBearing: 0 });
    await fireEvent.click(screen.getByRole('button', { name: 'Stop guiding' }));
    expect(get(guidance)).toBeNull();
  });

  it('says when the position it is working from is old', () => {
    guidance.set({ kind: 'point', name: 'X', lon: 19.4, lat: -33.4 });
    render(GuideStrip, { fix: { lon: 19.4, lat: -33.5, accuracy: 8, at: Date.now() - 6 * 60_000 }, mapBearing: 0 });
    expect(screen.getByRole('status').textContent).toContain('position 6 min old');
  });
});
