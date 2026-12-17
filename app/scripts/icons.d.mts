export function cubics(d: string): number[][];
export function dotsAlong(d: string, gap: number): [number, number][];
export function vectorBody(svg: string, options?: { background?: 'as-drawn' | 'circle' | 'none' }): string;
export const WEB_ICONS: { file: string; master: string; size: number }[];
export function rasterise(page: import('@playwright/test').Page, svg: string, size: number): Promise<Buffer>;
