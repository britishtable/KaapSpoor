import { describe, expect, it } from 'vitest';
import { sunset, hhmm } from './sun';

describe('sunset', () => {
  it('is about 17:57 UTC (19:57 SAST) in Cape Town on the summer solstice', () => {
    const t = sunset(new Date(Date.UTC(2026, 11, 21, 10)), -33.92, 18.42)!;
    const min = t.getUTCHours() * 60 + t.getUTCMinutes();
    expect(Math.abs(min - (17 * 60 + 57))).toBeLessThanOrEqual(4);
  });
  it('comes earlier further east, at the Hex in December', () => {
    const ct = sunset(new Date(Date.UTC(2026, 11, 10, 10)), -33.92, 18.42)!;
    const hex = sunset(new Date(Date.UTC(2026, 11, 10, 10)), -33.47, 19.45)!;
    expect(ct.getTime() - hex.getTime()).toBeGreaterThan(3 * 60_000);
  });
  it('formats as a clock time', () => {
    expect(hhmm(new Date(2026, 11, 10, 7, 5))).toBe('07:05');
  });
  it("gives tonight's sunset just after midnight, not last night's", () => {
    const t = sunset(new Date(2026, 11, 8, 0, 30), -33.47, 19.4)!;
    expect(t.getDate()).toBe(8);
  });
});
