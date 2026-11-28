import type { AreaSummary } from '../data/area-map';

/** "grades 1–5", "grade 3", or null when no route in the area has a numbered grade. */
export function gradesText(s: AreaSummary): string | null {
  if (!s.grades) return null;
  return s.grades.low === s.grades.high ? `grade ${s.grades.low}` : `grades ${s.grades.low}–${s.grades.high}`;
}

export function routesText(n: number): string {
  return `${n} ${n === 1 ? 'route' : 'routes'}`;
}
