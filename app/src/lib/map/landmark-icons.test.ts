import { describe, expect, it, vi } from 'vitest';
import { ICON_KINDS, iconId, onMissingImage } from './landmark-icons';
import { POI_KINDS } from './style';

describe('landmark icons', () => {
  it('has an icon for every point kind and for peaks, each in the colour the kind already has', () => {
    for (const [kind, colour] of POI_KINDS) expect(ICON_KINDS[kind]?.colour).toBe(colour);
    expect(ICON_KINDS.peak?.colour).toBe('#5b4636');
    for (const k of Object.values(ICON_KINDS)) expect(k.path.length).toBeGreaterThan(5);
  });

  it('names its images with a prefix of their own', () => {
    expect(iconId('hut')).toBe('lm-hut');
  });

  it('supplies an icon the map asks for, once, at twice the pixel density', () => {
    const img = { width: 48, height: 48, data: new Uint8ClampedArray(48 * 48 * 4) } as ImageData;
    const draw = vi.fn(() => img);
    const added: [string, unknown, unknown][] = [];
    const map = { hasImage: (id: string) => added.some((a) => a[0] === id), addImage: (id: string, i: ImageData, o: { pixelRatio: number }) => void added.push([id, i, o]) };
    onMissingImage(map, 'lm-hut', draw);
    onMissingImage(map, 'lm-hut', draw);
    expect(added).toEqual([['lm-hut', img, { pixelRatio: 2 }]]);
    expect(draw).toHaveBeenCalledWith('hut', 2);
  });

  it('leaves images that are not landmark icons, and kinds it has no icon for, alone', () => {
    const draw = vi.fn(() => null);
    const map = { hasImage: () => false, addImage: vi.fn() };
    onMissingImage(map, 'route-arrow', draw);
    onMissingImage(map, 'lm-nope', draw);
    expect(map.addImage).not.toHaveBeenCalled();
  });
});
