import { render, screen, fireEvent } from '@testing-library/svelte';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureSession } from '$lib/account/session';

vi.mock('$lib/api/config', () => ({ apiBaseUrl: () => 'http://srv' }));

import Page from './+page.svelte';

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let sent: { token: string; password: string }[] = [];
let answer: () => Response;

beforeEach(() => {
	sent = [];
	answer = () => new Response(null, { status: 204 });
	const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const req = input instanceof Request ? input : new Request(input, init);
		sent.push(await req.json());
		return answer();
	}) as typeof fetch;
	configureSession({ fetch: f, baseUrl: 'http://srv' });
	location.hash = '#token=tok-123';
});

describe('reset password page', () => {
	it('sets the new password with the token from the link, then points to sign in', async () => {
		render(Page);
		await fireEvent.input(screen.getByLabelText('New password'), { target: { value: 'a-new-password' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Set new password' }));
		expect((await screen.findByRole('status')).textContent).toMatch(/password has been changed/i);
		expect(sent).toEqual([{ token: 'tok-123', password: 'a-new-password' }]);
		expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toMatch(/\/account$/);
		expect(screen.queryByLabelText('New password')).toBeNull();
		// The token does not stay in the address bar.
		expect(location.hash).toBe('');
	});

	it('refuses a short password without asking the server', async () => {
		render(Page);
		await fireEvent.input(screen.getByLabelText('New password'), { target: { value: 'short' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Set new password' }));
		expect((await screen.findByRole('alert')).textContent).toMatch(/at least 10 characters/i);
		expect(sent).toEqual([]);
	});

	it('says a spent link is spent and offers a new one', async () => {
		answer = () => json({ detail: 'This link has expired or was already used. Ask for a new one.' }, 400);
		render(Page);
		await fireEvent.input(screen.getByLabelText('New password'), { target: { value: 'a-new-password' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Set new password' }));
		expect((await screen.findByRole('alert')).textContent).toMatch(/expired or was already used/i);
		expect(screen.getByRole('link', { name: /ask for a new link/i }).getAttribute('href')).toMatch(/\/account$/);
	});

	it('opened without a link, says so instead of showing a form', () => {
		location.hash = '';
		render(Page);
		expect(screen.queryByLabelText('New password')).toBeNull();
		expect(screen.getByText(/open the link in the email/i)).toBeTruthy();
	});
});
