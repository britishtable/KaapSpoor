import { expect, it, vi } from 'vitest';

const getStatus = vi.hoisted(() => vi.fn());
vi.mock('@capacitor/network', () => ({ Network: { getStatus } }));

import { connection } from './connection';

it.each([
  [{ connected: true, connectionType: 'wifi' }, 'wifi'],
  [{ connected: true, connectionType: 'cellular' }, 'cellular'],
  [{ connected: false, connectionType: 'none' }, 'none'],
  [{ connected: false, connectionType: 'wifi' }, 'none'],
  [{ connected: true, connectionType: 'unknown' }, 'unknown'],
  [{ connected: true, connectionType: 'ethernet' }, 'unknown']
])('reads %o as %s', async (status, expected) => {
  getStatus.mockResolvedValueOnce(status);
  await expect(connection()).resolves.toBe(expected);
});

it('is unknown when the phone will not say', async () => {
  getStatus.mockRejectedValueOnce(new Error('no plugin'));
  await expect(connection()).resolves.toBe('unknown');
});
