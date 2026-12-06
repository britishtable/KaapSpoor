import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import TrackButton from './TrackButton.svelte';

const pt = (lat: number, at: number) => ({ lon: 19.32, lat, at, accuracy: 5 });
const base = { problem: null, onstart: vi.fn(), onstop: vi.fn(), onexport: vi.fn(), onclear: vi.fn() };

describe('TrackButton', () => {
  it('offers to record when off', () => {
    render(TrackButton, { ...base, recording: false, points: [] });
    expect(screen.getByRole('button', { name: 'Record track' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export GPX' })).toBeNull();
  });

  it('shows distance and time while recording, and stops', async () => {
    const onstop = vi.fn();
    render(TrackButton, { ...base, onstop, recording: true, points: [pt(-33.48, 0), pt(-33.48018, 25 * 60_000)] });
    await fireEvent.click(screen.getByRole('button', { name: /Stop recording/ }));
    expect(onstop).toHaveBeenCalled();
    expect(screen.getByText('20 m · 25 min')).toBeTruthy();
  });

  it('asks twice before clearing', async () => {
    const onclear = vi.fn();
    render(TrackButton, { ...base, onclear, recording: false, points: [pt(-33.48, 0), pt(-33.48018, 1000)] });
    await fireEvent.click(screen.getByRole('button', { name: 'Clear track' }));
    expect(onclear).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('button', { name: 'Tap again to clear' }));
    expect(onclear).toHaveBeenCalled();
  });

  it('exports a GPX', async () => {
    const onexport = vi.fn();
    render(TrackButton, { ...base, onexport, recording: false, points: [pt(-33.48, 0), pt(-33.48018, 1000)] });
    await fireEvent.click(screen.getByRole('button', { name: 'Export GPX' }));
    expect(onexport).toHaveBeenCalled();
  });
});
