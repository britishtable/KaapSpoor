// Build the Android app and install it on the one connected phone.
//
//   npm run android              # release build
//   npm run android -- --debug   # debug build, inspectable over devtools
//
// Both are signed with the same key, which lives outside the repo (see
// android/README.md). This never uninstalls anything: an uninstall deletes the
// hikes logged on the phone.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(app, 'android');
const windows = process.platform === 'win32';

/** The same rule as android/app/build.gradle. */
export function keystorePropertiesPath() {
  return resolve(
    process.env.KAAPSPOOR_KEYSTORE_PROPERTIES || join(homedir(), '.kaapspoor', 'keystore.properties')
  );
}

/** @param {string} propsText @returns {Record<string, string>} */
function parseProps(propsText) {
  return Object.fromEntries(
    propsText
      .split(/\r?\n/)
      .filter((line) => line.includes('=') && !/^\s*[#!]/.test(line))
      .map((line) => {
        const at = line.indexOf('=');
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      })
  );
}

/**
 * Why the app cannot be signed, or null when it can.
 * @param {string | null} propsText the text of keystore.properties, null when there is none
 * @param {boolean} storeExists whether the key file it names exists
 * @returns {string | null}
 */
export function keyProblem(propsText, storeExists) {
  if (propsText === null) {
    return (
      'There is no keystore.properties. If KaapSpoor is already installed on a phone, restore the ' +
      'key and its properties from your backup: a new key cannot update it. ' +
      'For a first key, run npm run android:key.'
    );
  }
  const props = parseProps(propsText);
  const missing = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'].filter((f) => !props[f]);
  if (missing.length > 0) {
    return (
      `keystore.properties has no ${missing.join(', ')}. Restore it from your backup, ` +
      'or run npm run android:key if there has never been a key.'
    );
  }
  if (!storeExists) {
    return `The signing key ${props.storeFile} is missing: restore it from your backup. A new key cannot update the installed app.`;
  }
  return null;
}

/**
 * What to say about a new key that is not the one in android/signing-cert.sha256.
 * @param {string | null} recorded the text of that file, null when there is none
 * @param {string} actual the new key's certificate SHA-256, lowercase hex
 * @returns {string | null}
 */
export function fingerprintProblem(recorded, actual) {
  if (recorded === null || recorded.trim() === actual) return null;
  return (
    'This is not the key KaapSpoor is signed with, and the build will refuse it.\n' +
    `  recorded in android/signing-cert.sha256: ${recorded.trim()}\n` +
    `  this new key:                            ${actual}\n` +
    'If you have the old key, restore it from your backup instead. ' +
    'Change that file only if no phone has the app: a phone that has it can only take the new key ' +
    'by deleting the app and its hikes. Do not overwrite a backup of the old key with this one.'
  );
}

/**
 * The serial of the only connected device, or null when there is none, there
 * are several, or it has not allowed this computer.
 * @param {string} adbDevices the output of `adb devices`
 * @returns {string | null}
 */
export function deviceToInstallOn(adbDevices) {
  const rows = adbDevices.split(/\r?\n/).filter((line) => /^\S+\t/.test(line));
  if (rows.length !== 1) return null;
  const [serial, state] = rows[0].split('\t');
  return state.trim() === 'device' ? serial : null;
}

/** @param {string} releaseFile the text of a JDK's `release` file @returns {number | null} */
export function javaMajor(releaseFile) {
  const m = /^JAVA_VERSION="(?:1\.)?(\d+)/m.exec(releaseFile);
  return m ? Number(m[1]) : null;
}

/** @param {string} home */
function isJdk21(home) {
  const release = join(home, 'release');
  return existsSync(release) && javaMajor(readFileSync(release, 'utf-8')) === 21;
}

/**
 * JAVA_HOME if it is a JDK 21, else the one Android Studio ships. The Java on
 * PATH is never used: it can be any version.
 * @returns {string}
 */
export function findJdk() {
  const studio = 'C:\\Program Files\\Android\\Android Studio\\jbr';
  const found = [process.env.JAVA_HOME, studio].find((home) => home && isJdk21(home));
  if (!found) {
    fail(`The Android build needs a JDK 21. Set JAVA_HOME to one, or install Android Studio (looked in ${studio}).`);
  }
  return /** @type {string} */ (found);
}

/** @param {string} message @returns {never} */
export function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

/**
 * The SDK, as Gradle will see it: local.properties when there is one, else it
 * is written from ANDROID_HOME or Android Studio's default place.
 */
function findSdk() {
  const file = join(android, 'local.properties');
  if (existsSync(file)) {
    // A properties file written by Android Studio escapes ':' and '\'.
    const dir = parseProps(readFileSync(file, 'utf-8'))['sdk.dir']?.replace(/\\(.)/g, '$1');
    if (dir && existsSync(dir)) return dir;
    fail(`${file} does not name an Android SDK that exists. Delete it and run this again.`);
  }
  const dir = [
    process.env.ANDROID_HOME,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
  ].find((d) => d && existsSync(d));
  if (!dir) fail('No Android SDK found. Set ANDROID_HOME to one, or install Android Studio.');
  writeFileSync(file, `sdk.dir=${dir.replaceAll('\\', '/')}\n`);
  return dir;
}

/** @param {string} cmd @param {string[]} args @param {import('node:child_process').SpawnSyncOptions} options */
function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { cwd: app, stdio: 'inherit', ...options });
  if (r.error) fail(`Could not run ${cmd}: ${r.error.message}`);
  if (r.status !== 0) process.exit(r.status ?? 1);
}

function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== '--debug');
  if (unknown.length > 0) fail(`Unknown option ${unknown.join(' ')}. The only one is --debug.`);
  const debug = args.includes('--debug');

  // Before the build, not after it: Gradle checks again, so it cannot be
  // skipped by running Gradle alone.
  const propsPath = keystorePropertiesPath();
  const propsText = existsSync(propsPath) ? readFileSync(propsPath, 'utf-8') : null;
  const problem = keyProblem(propsText, existsSync(parseProps(propsText ?? '').storeFile ?? ''));
  if (problem) fail(`Not building (${propsPath}).\n${problem}`);

  const jdk = findJdk();
  const sdk = findSdk();

  run(process.execPath, [join(app, 'scripts', 'build-native.mjs')]);
  run(process.execPath, [join(app, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), 'sync', 'android']);

  // gradlew.bat needs a shell on Windows; both arguments are fixed strings.
  run(windows ? '.\\gradlew.bat' : './gradlew', [debug ? ':app:assembleDebug' : ':app:assembleRelease'], {
    cwd: android,
    shell: windows,
    env: { ...process.env, JAVA_HOME: jdk, KAAPSPOOR_KEYSTORE_PROPERTIES: propsPath }
  });

  const type = debug ? 'debug' : 'release';
  const apk = join(android, 'app', 'build', 'outputs', 'apk', type, `app-${type}.apk`);
  if (!existsSync(apk)) fail(`Gradle finished without writing ${apk}`);
  console.log(`\nBuilt ${apk}`);

  const adb = join(sdk, 'platform-tools', windows ? 'adb.exe' : 'adb');
  const devices = spawnSync(adb, ['devices'], { encoding: 'utf-8' });
  const serial = deviceToInstallOn(devices.stdout ?? '');
  if (!serial) {
    console.log('Not installed: connect one phone, unlocked, with USB debugging allowed. `adb devices` says:');
    console.log(devices.stdout?.trim() || String(devices.error?.message ?? devices.stderr));
    return;
  }
  const install = spawnSync(adb, ['-s', serial, 'install', '-r', apk], { stdio: 'inherit' });
  if (install.status !== 0) {
    fail(
      'Not installed. Do not uninstall the app to get round this: that deletes the hikes on the phone.\n' +
        'A signature mismatch means the app there was signed with another key.'
    );
  }
}

if (basename(process.argv[1] ?? '') === 'android.mjs') main();
