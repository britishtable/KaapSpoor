import { render, screen } from '@testing-library/svelte';
import { describe, it, expect } from 'vitest';
import Page from './+page.svelte';

describe('privacy policy', () => {
	it('names who is responsible and how to reach them', () => {
		render(Page);
		expect(screen.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeTruthy();
		expect(screen.getAllByText(/Student Trove/).length).toBeGreaterThan(0);
		const mail = screen.getAllByRole('link', { name: 'developer@studenttrove.co.za' })[0];
		expect(mail.getAttribute('href')).toBe('mailto:developer@studenttrove.co.za');
	});

	it('says what is public, where data is kept, and how to delete and complain', () => {
		const { container } = render(Page);
		const text = container.textContent ?? '';
		expect(text).toMatch(/Former member/);
		expect(text).toMatch(/Frankfurt/);
		expect(text).toMatch(/Delete account/);
		expect(text).toMatch(/Information Regulator/);
		expect(screen.getByRole('link', { name: /account page/i }).getAttribute('href')).toMatch(/\/account$/);
	});
});
