import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import PurposeChip from './PurposeChip.svelte';

describe('PurposeChip', () => {
  it('says the purpose is on, and leaves it on a press', async () => {
    const onclear = vi.fn();
    render(PurposeChip, { props: { label: 'Scrambles', onclear } });
    expect(screen.getByText('Scrambles')).toBeTruthy();
    const x = screen.getByRole('button', { name: 'Leave Scrambles, show everything' });
    expect(x.textContent?.trim()).toBe('×');
    await fireEvent.click(x);
    expect(onclear).toHaveBeenCalledTimes(1);
  });
});
