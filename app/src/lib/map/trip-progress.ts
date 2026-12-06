import { formatDistance, profilePoints, type Point3 } from './profile';
import { routeStatus, type RouteStatus } from '$lib/position/route-status';
import type { Fix } from '$lib/position/source';
import type { TrackPoint } from '$lib/track/track';
import { haversineM } from './snap';

/** Naismith's rule: an hour per 5 km, plus an hour per 600 m of climb. Seconds. */
export function naismithS(distanceM: number, ascentM: number): number {
  return (distanceM / 5000 + ascentM / 600) * 3600;
}

export function formatDuration(s: number): string {
  const min = Math.max(0, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

const MIN_SAMPLE_MS = 30 * 60_000;

/**
 * How the hiker is going against Naismith today: the time taken over today's breadcrumb,
 * divided by what Naismith allows for its distance and climb. 1 until there is half an hour of
 * today to go on; kept within 0.6-2.5 so one slow scramble or a long lunch cannot run away with it.
 */
export function paceFactor(track: TrackPoint[], now: number): number {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const today = track.filter((p) => p.at >= startOfDay.getTime() && p.at <= now);
  if (today.length < 2 || today[today.length - 1].at - today[0].at < MIN_SAMPLE_MS) return 1;
  let dist = 0;
  let up = 0;
  for (let i = 1; i < today.length; i++) {
    dist += haversineM([today[i - 1].lon, today[i - 1].lat], [today[i].lon, today[i].lat]);
    const a = today[i - 1].alt;
    const b = today[i].alt;
    if (a != null && b != null && b > a) up += b - a;
  }
  const expected = naismithS(dist, up);
  if (expected <= 0) return 2.5;
  const taken = (today[today.length - 1].at - today[0].at) / 1000;
  return Math.min(2.5, Math.max(0.6, taken / expected));
}

export interface DayProgress {
  status: RouteStatus;
  headline: string;
  detail: string;
  remainingM: number;
  climbLeftM: number;
  etaS: number;
}

/** Where the hiker is on a day's line, and what is left of it. */
export function dayProgress(input: {
  coords: Point3[];
  fix: Fix;
  prev: RouteStatus | null;
  now: number;
  pace: number;
}): DayProgress | null {
  const { coords, fix, prev, now, pace } = input;
  const status = routeStatus({ fix, lineCoords: coords, pin: null, prev, now });
  const measured = status.kind === 'rough' ? status.prevGood : status;
  if (!measured || (measured.kind !== 'on' && measured.kind !== 'off')) {
    return { status, headline: 'Waiting for a better GPS fix', detail: '', remainingM: 0, climbLeftM: 0, etaS: 0 };
  }
  const prof = profilePoints(coords);
  let climbLeftM = 0;
  for (let i = 1; i < prof.length; i++) {
    if (prof[i].distanceM <= measured.alongM) continue;
    const rise = prof[i].elevationM - prof[i - 1].elevationM;
    if (rise > 0) climbLeftM += rise;
  }
  climbLeftM = Math.round(climbLeftM / 10) * 10;
  const remainingM = measured.remainingM;
  const etaS = naismithS(remainingM, climbLeftM) * pace;
  const arrive = new Date(now + etaS * 1000);
  const hhmm = `${String(arrive.getHours()).padStart(2, '0')}:${String(arrive.getMinutes()).padStart(2, '0')}`;
  const headline = measured.kind === 'off'
    ? `Off the day's line by ${formatDistance(measured.offM)}`
    : `${formatDistance(remainingM)} · +${climbLeftM} m to go`;
  const detail = measured.kind === 'off'
    ? `${formatDistance(remainingM)} · +${climbLeftM} m left once back on it`
    : `~${formatDuration(etaS)} left · arrive ${hhmm}`;
  return { status, headline, detail, remainingM, climbLeftM, etaS };
}
