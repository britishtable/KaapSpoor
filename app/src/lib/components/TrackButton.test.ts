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

  it('saves the stopped track under a name the hiker can change', async () => {
    const onsave = vi.fn(async () => {});
    render(TrackButton, { ...base, onsave, recording: false, points: [pt(-33.48, Date.UTC(2026, 11, 17, 8)), pt(-33.48018, Date.UTC(2026, 11, 17, 9))] });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const name = screen.getByLabelText('Track name') as HTMLInputElement;
    expect(name.value).toBe('Track 17 Dec 2026');
    await fireEvent.input(name, { target: { value: 'Morning loop' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save track' }));
    expect(onsave).toHaveBeenCalledWith('Morning loop');
  });

  it('can back out of saving, and offers no Save while recording or with nothing to save', async () => {
    const onsave = vi.fn(async () => {});
    const view = render(TrackButton, { ...base, onsave, recording: false, points: [pt(-33.48, 0), pt(-33.48018, 1000)] });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Track name')).toBeNull();
    expect(onsave).not.toHaveBeenCalled();
    await view.rerender({ recording: true });
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await view.rerender({ recording: false, points: [] });
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says so when the track could not be saved, and keeps the name form open', async () => {
    const onsave = vi.fn(async () => { throw new Error('disk full'); });
    render(TrackButton, { ...base, onsave, recording: false, points: [pt(-33.48, 0), pt(-33.48018, 1000)] });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Save track' }));
    expect(await screen.findByText("Couldn't save the track. Try again.")).toBeTruthy();
    expect(screen.getByLabelText('Track name')).toBeTruthy();
  });
});
