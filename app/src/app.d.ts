// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** Set by the home page when it goes into an area: the area it came from (null: the top). */
			areaFrom?: string | null;
		}
		// interface Platform {}
	}
}

export {};
