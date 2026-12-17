import { writable } from 'svelte/store';
import { base } from '$app/paths';
import { GpxError, parseGpx } from './gpx';
import { addTracks } from './store';

/**
 * What My tracks should show because of a file opened from another app: the track it became,
 * how many it became, or why it was refused. The page takes it and clears it.
 */
export const openedTrack = writable<{ id?: string; note?: string; problem?: string } | null>(null);

/** A file handed over by the phone: its text, or why there is none. */
export interface OpenedFile {
  name: string;
  text?: string;
  tooBig?: boolean;
}

/** Imports a file another app opened Spoorsny with, then goes to My tracks to show the result. */
export async function importOpened(file: OpenedFile, go: (path: string) => unknown): Promise<void> {
  try {
    if (file.tooBig) throw new GpxError('This file is too big to import (20 MB at most).');
    if (file.text === undefined) throw new GpxError("Couldn't read that file. Try opening it again.");
    const saved = await addTracks(parseGpx(file.text, file.name), 'imported');
    openedTrack.set(saved.length === 1 ? { id: saved[0].id } : { note: `Imported ${saved.length} tracks.` });
  } catch (e) {
    openedTrack.set({ problem: e instanceof GpxError ? e.message : "Couldn't import that file. Try again." });
  }
  await go(`${base}/tracks`);
}
