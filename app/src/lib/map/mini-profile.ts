/** A small height profile for a card: an SVG area path, its height range and an optional marker. */
export function miniProfile(
  pts: { distanceM: number; elevationM: number }[],
  w: number,
  h: number,
  markerM?: number | null
): { area: string; line: string; top: number; bottom: number; marker: { x: number; y: number } | null } {
  const total = pts[pts.length - 1]?.distanceM || 1;
  const top = Math.max(...pts.map((p) => p.elevationM));
  const bottom = Math.min(...pts.map((p) => p.elevationM));
  const span = top - bottom || 1;
  const pad = 2;
  const x = (d: number) => Math.round((d / total) * w * 10) / 10;
  const y = (e: number) => Math.round((pad + (1 - (e - bottom) / span) * (h - 2 * pad)) * 10) / 10;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.distanceM)},${y(p.elevationM)}`).join(' ');
  const area = `M0,${h} ${pts.map((p) => `L${x(p.distanceM)},${y(p.elevationM)}`).join(' ')} L${w},${h} Z`;
  let marker: { x: number; y: number } | null = null;
  if (markerM != null) {
    const i = Math.max(1, pts.findIndex((p) => p.distanceM >= markerM));
    const a = pts[i - 1];
    const b = pts[Math.min(i, pts.length - 1)];
    const t = b.distanceM > a.distanceM ? (markerM - a.distanceM) / (b.distanceM - a.distanceM) : 0;
    marker = { x: x(markerM), y: y(a.elevationM + t * (b.elevationM - a.elevationM)) };
  }
  return { area, line, top: Math.round(top), bottom: Math.round(bottom), marker };
}
