import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('app.html', () => {
  it('stops pinch from zooming the page, so a pinch always zooms the map and never a card', () => {
    const html = readFileSync('src/app.html', 'utf-8');
    const vp = html.match(/name="viewport" content="([^"]+)"/)![1];
    expect(vp).toContain('maximum-scale=1');
    expect(vp).toContain('user-scalable=no');
  });
});
