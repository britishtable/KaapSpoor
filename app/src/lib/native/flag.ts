// True only in the Android build. Vite inlines the value at build time, so the
// web bundle carries a constant false and the branches behind it can be dropped.
// This is the only place the variable is read in app code.
export const NATIVE: boolean = import.meta.env.VITE_KS_NATIVE === '1';
