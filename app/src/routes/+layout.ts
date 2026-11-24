import { NATIVE } from '$lib/native/flag';

// The native build is a single page app: nothing prerendered, nothing rendered
// on a server.
export const prerender = !NATIVE;
export const ssr = !NATIVE;
