import { writable } from 'svelte/store';

/**
 * What a tap on the map opened, shown in a card docked at the bottom of the screen rather than
 * a popup pinned to the map: it can never sit off-screen, and it does not move or scale with
 * the map.
 */
export interface Card {
  title: string;
  sub?: string;
  text?: string | null;
  lines?: { text: string; tone?: 'water' | 'muted' | 'warn' }[];
  sources?: { title: string; host: string; url: string }[];
  link?: { href: string; label: string };
  /** A guide route's grade, set as a printed guide sets it: the level, then its stars. */
  grade?: { level: string; stars: number };
  /** A height profile (a trip day's), with where the hiker is along it when following. */
  profile?: { points: { distanceM: number; elevationM: number }[]; markerM?: number | null };
  /** A note to edit in place (a marked spot's). */
  edit?: { value: string; placeholder: string; save: (v: string) => void };
  /** Buttons under the text: Navigate here, Follow this day, Delete. */
  actions?: { label: string; run: () => void; tone?: 'primary' | 'danger' }[];
  /** Where on the map it was tapped, so the map can keep that spot above the card. */
  at?: [number, number];
}

export const infoCard = writable<Card | null>(null);
export const showCard = (c: Card) => infoCard.set(c);
export const closeCard = () => infoCard.set(null);
