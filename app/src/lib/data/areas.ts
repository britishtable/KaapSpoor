/** "atlantic-west" -> "Atlantic West": a route's area path, for a crumb. */
export function humanizeArea(segment: string): string {
  return segment
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}
