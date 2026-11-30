import { describe, it, expect } from 'vitest';
import { cardPlacement, placeCard } from './card-placement';

const PANE = { width: 648, height: 714 };
const W = 272, H = 280;

function overlaps(a: { left: number; top: number; right: number; bottom: number }, b: typeof a) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

describe('placeCard', () => {
  it('sets the card to the right of an area when there is room', () => {
    const area = { left: 100, top: 300, right: 200, bottom: 400 };
    const p = placeCard(area, W, H, PANE.width, PANE.height);
    expect(p.left).toBeGreaterThan(area.right);
    // Vertically centred on the area.
    expect(p.top + H / 2).toBeCloseTo(350);
  });

  it('goes left when the right would run off the pane (Silvermine at the opening view)', () => {
    const area = { left: 358, top: 345, right: 452, bottom: 450 };
    const p = placeCard(area, W, H, PANE.width, PANE.height);
    expect(p.left + W).toBeLessThan(area.left);
  });

  it('goes below a wide area that leaves no room at either side (Table Mountain)', () => {
    const area = { left: 255, top: 75, right: 440, bottom: 240 };
    const p = placeCard(area, W, H, PANE.width, PANE.height);
    expect(p.top).toBeGreaterThan(area.bottom);
    expect(overlaps({ left: p.left, top: p.top, right: p.left + W, bottom: p.top + H }, area)).toBe(false);
  });

  it('never covers the area when any side has room, and always stays inside the pane', () => {
    for (const area of [
      { left: 0, top: 0, right: 300, bottom: 300 },
      { left: 350, top: 400, right: 640, bottom: 710 },
      { left: 200, top: 500, right: 400, bottom: 700 }
    ]) {
      const p = placeCard(area, W, H, PANE.width, PANE.height);
      expect(overlaps({ left: p.left, top: p.top, right: p.left + W, bottom: p.top + H }, area)).toBe(false);
      expect(p.left).toBeGreaterThanOrEqual(8);
      expect(p.top).toBeGreaterThanOrEqual(8);
      expect(p.left + W).toBeLessThanOrEqual(PANE.width);
      expect(p.top + H).toBeLessThanOrEqual(PANE.height);
    }
  });

  it('keeps inside the pane even when the area fills it', () => {
    const p = placeCard({ left: 0, top: 0, right: 648, bottom: 714 }, W, H, PANE.width, PANE.height);
    expect(p.left).toBeGreaterThanOrEqual(8);
    expect(p.top + H).toBeLessThanOrEqual(PANE.height);
  });
});

describe('cardPlacement', () => {
  it('is a CSS position with the width', () => {
    expect(cardPlacement({ left: 100, top: 300, right: 200, bottom: 400 }, W, H, PANE.width, PANE.height))
      .toMatch(/^left: \d+px; top: \d+px; width: 272px;$/);
  });
});
