import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@capacitor/geolocation', () => ({ Geolocation: {} }));
const setSource = vi.hoisted(() => vi.fn());
vi.mock('../position/live', () => ({ setSource }));
const app = vi.hoisted(() => ({
	handler: null as null | ((e: { canGoBack: boolean }) => void),
	addListener: vi.fn(),
	minimizeApp: vi.fn(),
	exitApp: vi.fn()
}));
vi.mock('@capacitor/app', () => ({
	App: { addListener: app.addListener, minimizeApp: app.minimizeApp, exitApp: app.exitApp }
}));

import { nativeSource } from './position';
import { startNative } from './start';

beforeEach(() => {
	app.handler = null;
	app.addListener.mockReset().mockImplementation(async (name: string, h: (e: { canGoBack: boolean }) => void) => {
		if (name === 'backButton') app.handler = h;
		return { remove: async () => {} };
	});
	app.minimizeApp.mockReset();
	app.exitApp.mockReset();
	document.head.innerHTML = '<meta name="viewport" content="width=device-width, initial-scale=1">';
});
afterEach(() => vi.restoreAllMocks());

it("startNative makes live position use the phone's own location", async () => {
	await startNative();
	expect(setSource).toHaveBeenCalledWith(nativeSource);
});

it('back closes something open on the page first, and goes nowhere', async () => {
	const back = vi.spyOn(history, 'back').mockImplementation(() => {});
	const use = (e: Event) => e.preventDefault();
	window.addEventListener('kaapspoor:back', use);
	await startNative();
	app.handler!({ canGoBack: true });
	window.removeEventListener('kaapspoor:back', use);
	expect(back).not.toHaveBeenCalled();
	expect(app.minimizeApp).not.toHaveBeenCalled();
});

it('back with history goes back a page', async () => {
	const back = vi.spyOn(history, 'back').mockImplementation(() => {});
	await startNative();
	app.handler!({ canGoBack: true });
	expect(back).toHaveBeenCalledOnce();
	expect(app.minimizeApp).not.toHaveBeenCalled();
});

it("back on a later page goes back even when the WebView says it can't", async () => {
	const back = vi.spyOn(history, 'back').mockImplementation(() => {});
	history.pushState({}, '', '/route/x');
	await startNative();
	history.pushState({}, '', '/route/y');
	app.handler!({ canGoBack: false });
	expect(back).toHaveBeenCalledOnce();
	history.pushState({}, '', '/');
});

it('back with no history sends the app to the background, never exits it', async () => {
	const back = vi.spyOn(history, 'back').mockImplementation(() => {});
	await startNative();
	app.handler!({ canGoBack: false });
	expect(app.minimizeApp).toHaveBeenCalledOnce();
	expect(app.exitApp).not.toHaveBeenCalled();
	expect(back).not.toHaveBeenCalled();
});

it('the viewport meta gains viewport-fit=cover, once', async () => {
	await startNative();
	await startNative();
	const content = document.querySelector('meta[name="viewport"]')!.getAttribute('content')!;
	expect(content).toContain('width=device-width');
	expect(content.match(/viewport-fit=cover/g)).toHaveLength(1);
});
