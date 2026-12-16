import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import PurposeControl from './PurposeControl.svelte';
import type { PurposeId } from '../data/purposes';

const mount = (over: Record<string, unknown> = {}) => {
  const onchoose = vi.fn();
  const onregion = vi.fn();
  render(PurposeControl, {
    props: { value: null, counts: { scrambles: 97 }, elsewhere: {}, regionName: 'Hex River', onchoose, onregion, ...over }
  });
  return { onchoose, onregion };
};
const toggle = () => screen.getByRole('button', { expanded: false });
const open = () => fireEvent.click(toggle());

describe('PurposeControl', () => {
  it('closed, says Everything and shows no list', () => {
    mount();
    expect(toggle().textContent?.trim()).toBe('Everything');
    expect(screen.queryByRole('menuitemradio')).toBeNull();
  });

  it('closed with a purpose chosen, says its label', () => {
    mount({ value: 'scrambles' satisfies PurposeId });
    expect(toggle().textContent?.trim()).toBe('Scrambles');
  });

  it('open, shows the heading, both blurbs and the count', async () => {
    mount();
    await open();
    expect(screen.getByText('What are you here for?')).toBeTruthy();
    expect(screen.getByText('The whole map')).toBeTruthy();
    expect(screen.getByText('Graded routes, by how hard you want')).toBeTruthy();
    expect(screen.getByText('97')).toBeTruthy();
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(2);
  });

  it('marks the chosen row checked', async () => {
    mount({ value: 'scrambles' });
    await open();
    expect(screen.getByRole('menuitemradio', { name: /Scrambles/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemradio', { name: /Everything/ }).getAttribute('aria-checked')).toBe('false');
  });

  it('choosing a purpose calls onchoose once and closes', async () => {
    const { onchoose } = mount();
    await open();
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /Scrambles/ }));
    expect(onchoose).toHaveBeenCalledTimes(1);
    expect(onchoose).toHaveBeenCalledWith('scrambles');
    expect(screen.queryByRole('menuitemradio')).toBeNull();
  });

  it('choosing Everything calls onchoose with null', async () => {
    const { onchoose } = mount({ value: 'scrambles' });
    await open();
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /Everything/ }));
    expect(onchoose).toHaveBeenCalledWith(null);
  });

  it('a purpose with none here is disabled and offers the region that has some', async () => {
    const { onchoose, onregion } = mount({
      counts: { scrambles: 0 },
      elsewhere: { scrambles: { regionId: 'cape-town', regionName: 'Cape Town', count: 97 } }
    });
    await open();
    const none = screen.getByText('Scrambles - none in Hex River yet');
    expect(none.closest('[aria-disabled="true"]')).toBeTruthy();
    await fireEvent.click(none);
    expect(onchoose).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('button', { name: '97 in Cape Town' }));
    expect(onregion).toHaveBeenCalledWith('cape-town', 'scrambles');
  });

  it('with none here and none elsewhere there is no region button', async () => {
    mount({ counts: { scrambles: 0 } });
    await open();
    expect(screen.getByText('Scrambles - none in Hex River yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^\d+ in / })).toBeNull();
  });

  it('Escape closes the list', async () => {
    mount();
    await open();
    await fireEvent.keyDown(screen.getByRole('menuitemradio', { name: /Scrambles/ }), { key: 'Escape' });
    expect(screen.queryByRole('menuitemradio')).toBeNull();
  });

  it('a choice hands focus back to the control', async () => {
    mount();
    await open();
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /Scrambles/ }));
    expect(document.activeElement).toBe(toggle());
  });

  it('Escape hands focus back to the control', async () => {
    mount();
    await open();
    const item = screen.getByRole('menuitemradio', { name: /Scrambles/ });
    item.focus();
    await fireEvent.keyDown(item, { key: 'Escape' });
    expect(document.activeElement).toBe(toggle());
  });

  it('the region line hands focus back to the control too', async () => {
    mount({ counts: { scrambles: 0 }, elsewhere: { scrambles: { regionId: 'cape-town', regionName: 'Cape Town', count: 97 } } });
    await open();
    await fireEvent.click(screen.getByRole('button', { name: '97 in Cape Town' }));
    expect(document.activeElement).toBe(toggle());
  });

  it('clicking the open control closes it', async () => {
    mount();
    await open();
    await fireEvent.click(screen.getByRole('button', { expanded: true }));
    expect(screen.queryByRole('menuitemradio')).toBeNull();
  });
});
