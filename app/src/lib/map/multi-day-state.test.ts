import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { chooseDay, closeHike, drawnByDay, forgetHikeDays, hikeDays, loadHikeDays, openHike, showHike } from './multi-day-state';
import type { DayCollection, MultiDayHike } from '$lib/data/multi-day';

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

describe("the region's day lines", () => {
  const lines = (routeId: string): DayCollection => ({
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { hike: 'h', day: 1, from: 'a', to: 'b', sleep: null, distanceM: 1, ascentM: 0, descentM: 0, basis: 'mapped', parts: [], routeId }, geometry: { type: 'LineString', coordinates: [[19, -33], [19.1, -33]] } }]
  });
  const ok = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body }) as Response;
  const fails = async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response;

  it("leave the hike's own line drawn until they have loaded, and after they fail", async () => {
    forgetHikeDays();
    const open = { routeId: 'r', day: null };
    expect(drawnByDay(open, 'r', get(hikeDays), 'hex-river')).toBeNull();
    await loadHikeDays('hex-river', 'x', fails as typeof fetch);
    expect(get(hikeDays)).toBeNull();
    expect(drawnByDay(open, 'r', get(hikeDays), 'hex-river')).toBeNull();
  });

  it('are asked for again after a failure, and draw the hike day by day once they land', async () => {
    forgetHikeDays();
    await loadHikeDays('hex-river', 'x', fails as typeof fetch);
    await loadHikeDays('hex-river', 'x', ok(lines('r')) as typeof fetch);
    expect(drawnByDay({ routeId: 'r', day: null }, 'r', get(hikeDays), 'hex-river')).toBe('r');
  });

  it("draw no hike whose route they lack, another region's, or one not selected", async () => {
    forgetHikeDays();
    await loadHikeDays('hex-river', 'x', ok(lines('other')) as typeof fetch);
    expect(drawnByDay({ routeId: 'r', day: null }, 'r', get(hikeDays), 'hex-river')).toBeNull();
    expect(drawnByDay({ routeId: 'other', day: null }, 'other', get(hikeDays), 'cape-town')).toBeNull();
    expect(drawnByDay({ routeId: 'other', day: null }, 'r', get(hikeDays), 'hex-river')).toBeNull();
    expect(drawnByDay(null, 'other', get(hikeDays), 'hex-river')).toBeNull();
    expect(drawnByDay({ routeId: 'other', day: null }, 'other', get(hikeDays), 'hex-river')).toBe('other');
  });
});
