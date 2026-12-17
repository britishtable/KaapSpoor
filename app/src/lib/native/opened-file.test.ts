import { beforeEach, describe, expect, it, vi } from 'vitest';

const plugin = {
  pending: null as { name: string; text?: string } | null,
  handler: null as (() => void) | null,
  async take() { const f = plugin.pending; plugin.pending = null; return { file: f }; },
  async addListener(_name: string, fn: () => void) { plugin.handler = fn; return { remove: async () => {} }; }
};
vi.mock('@capacitor/core', () => ({ registerPlugin: () => plugin }));

let watch: typeof import('./opened-file').watchOpenedFiles;
beforeEach(async () => {
  plugin.pending = null;
  plugin.handler = null;
  vi.resetModules();
  watch = (await import('./opened-file')).watchOpenedFiles;
});
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('files the phone opened Spoorsny with', () => {
  it('takes the file the app was started with', async () => {
    plugin.pending = { name: 'a.gpx', text: '<gpx/>' };
    const got: unknown[] = [];
    await watch((f) => got.push(f));
    expect(got).toEqual([{ name: 'a.gpx', text: '<gpx/>' }]);
  });

  it('takes a file opened while the app is running, once', async () => {
    const got: unknown[] = [];
    await watch((f) => got.push(f));
    expect(got).toEqual([]);
    plugin.pending = { name: 'b.gpx', text: 'x' };
    plugin.handler!();
    plugin.handler!();
    await settle();
    expect(got).toEqual([{ name: 'b.gpx', text: 'x' }]);
  });
});
