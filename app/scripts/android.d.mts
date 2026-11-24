export function keystorePropertiesPath(): string;
export function keyProblem(propsText: string | null, storeExists: boolean): string | null;
export function fingerprintProblem(recorded: string | null, actual: string): string | null;
export function deviceToInstallOn(adbDevices: string): string | null;
export function javaMajor(releaseFile: string): number | null;
export function findJdk(): string;
export function fail(message: string): never;
