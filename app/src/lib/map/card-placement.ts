/**
 * Where a computer's floating area card goes: beside the area it describes,
 * never over it. A card under the pointer would hide the very shape the reader
 * is looking at, and a card near the pointer covered half of Silvermine at the
 * opening view (measured, 1000 x 760), so the card is placed against the
 * area's box instead.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const MARGIN = 8;
const GAP = 16;
/** The map's zoom and locate buttons sit in the top-right corner; a card on the right keeps clear of them. */
const CONTROLS = 52;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

/** Right, left, below, then above; the first that fits whole wins, else the side with most room. */
export function placeCard(area: Box, w: number, h: number, paneW: number, paneH: number): { left: number; top: number } {
  const midY = clamp((area.top + area.bottom) / 2 - h / 2, MARGIN, paneH - h - MARGIN);
  const midX = clamp((area.left + area.right) / 2 - w / 2, MARGIN, paneW - w - MARGIN);
  const sides = [
    { room: paneW - CONTROLS - area.right - GAP, need: w, at: { left: area.right + GAP, top: midY } },
    { room: area.left - GAP - MARGIN, need: w, at: { left: area.left - GAP - w, top: midY } },
    { room: paneH - MARGIN - area.bottom - GAP, need: h, at: { left: midX, top: area.bottom + GAP } },
    { room: area.top - GAP - MARGIN, need: h, at: { left: midX, top: area.top - GAP - h } }
  ];
  const fits = sides.find((s) => s.room >= s.need);
  const best = fits ?? sides.reduce((a, b) => (b.room / b.need > a.room / a.need ? b : a));
  return {
    left: clamp(best.at.left, MARGIN, paneW - w - MARGIN),
    top: clamp(best.at.top, MARGIN, paneH - h - MARGIN)
  };
}

export function cardPlacement(area: Box, w: number, h: number, paneW: number, paneH: number): string {
  const p = placeCard(area, w, h, paneW, paneH);
  return `left: ${Math.round(p.left)}px; top: ${Math.round(p.top)}px; width: ${w}px;`;
}
