import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { chooseDay, closeHike, openHike, showHike } from './multi-day-state';
import type { MultiDayHike } from '$lib/data/multi-day';

const hike = { dayList: [{ day: 1 }, { day: 2 }] } as unknown as MultiDayHike;

describe('the open hike', () => {
  it('opens on the whole hike, and chooses a day it has', () => {
    showHike('r', hike);
    expect(get(openHike)).toEqual({ routeId: 'r', hike, day: null });
    chooseDay(2);
    expect(get(openHike)?.day).toBe(2);
    chooseDay(9);
    expect(get(openHike)?.day).toBe(2);
    chooseDay(null);
    expect(get(openHike)?.day).toBeNull();
  });

  it('chooses nothing with no hike open', () => {
    closeHike();
    chooseDay(1);
    expect(get(openHike)).toBeNull();
  });

  it('is closed only by the preview that opened it', () => {
    showHike('b', hike);
    closeHike('a');
    expect(get(openHike)?.routeId).toBe('b');
    closeHike('b');
    expect(get(openHike)).toBeNull();
  });
});
