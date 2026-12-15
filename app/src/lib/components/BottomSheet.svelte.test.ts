import { render, screen, fireEvent } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import BottomSheet from './BottomSheet.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>the list</p>' }));

describe('BottomSheet', () => {
  it('folds to one bar that says what is in it, and opens on a press', async () => {
    render(BottomSheet, { props: { children, label: 'Hiking areas', collapsed: true } });
    const bar = screen.getByRole('button', { name: 'Show Hiking areas' });
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    expect(bar.closest('aside')!.classList.contains('collapsed')).toBe(true);
    await fireEvent.click(bar);
    const open = screen.getByRole('button', { name: 'Hide Hiking areas' });
    expect(open.getAttribute('aria-expanded')).toBe('true');
    expect(open.closest('aside')!.classList.contains('collapsed')).toBe(false);
  });

  it('keeps its content in the page while folded, for a wide screen that never folds', () => {
    render(BottomSheet, { props: { children, label: 'Routes', collapsed: true } });
    expect(screen.getByText('the list')).toBeTruthy();
  });
});
