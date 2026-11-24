import { expect, it, vi } from 'vitest';

vi.mock('@capacitor/geolocation', () => ({ Geolocation: {} }));
const setSource = vi.hoisted(() => vi.fn());
vi.mock('../position/live', () => ({ setSource }));

import { nativeSource } from './position';
import { startNative } from './start';

it("startNative makes live position use the phone's own location", async () => {
	await startNative();
	expect(setSource).toHaveBeenCalledWith(nativeSource);
});
