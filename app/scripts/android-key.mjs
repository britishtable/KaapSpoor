// Create the one key every KaapSpoor test build is signed with, as
// `npm run android:key`. It never overwrites anything, and refuses while a key
// is recorded in android/signing-cert.sha256: a second key could not update an
// app installed with the first.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fail, findJdk, fingerprintProblem, keystorePropertiesPath } from './android.mjs';

const REPLACE = '--replace-recorded-key';
const recordFile = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'android', 'signing-cert.sha256');

/**
 * Make the key and its properties under temporary names, and give them their
 * real ones only when both are complete. A key without its password, or the
 * reverse, would look like one to restore from a backup that never existed.
 * @param {string} props where keystore.properties goes
 * @param {string} store where the key goes
 * @param {string} password
 * @param {(store: string, props: string) => void} make writes the key to `store`, or throws
 */
export function createKeyPair(props, store, password, make) {
  const dir = dirname(props);
  const id = randomBytes(4).toString('hex');
  const newProps = join(dir, `new-${id}-${basename(props)}`);
  const newStore = join(dir, `new-${id}-${basename(store)}`);
  const named = [];
  try {
    writeFileSync(
      newProps,
      [
        `storeFile=${store.replaceAll('\\', '/')}`,
        `storePassword=${password}`,
        'keyAlias=kaapspoor',
        `keyPassword=${password}`,
        ''
      ].join('\n'),
      { flag: 'wx', mode: 0o600 }
    );
    make(newStore, newProps);
    // A hard link and not a rename: a rename replaces a file that is in the way.
    linkSync(newStore, store);
    named.push(store);
    linkSync(newProps, props);
    named.push(props);
  } catch (e) {
    // Only what this run named: linkSync would have failed on anything else's.
    for (const file of named) rmSync(file, { force: true });
    throw e;
  } finally {
    for (const file of [newProps, newStore]) rmSync(file, { force: true });
  }
}

function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== REPLACE);
  if (unknown.length > 0) fail(`Unknown option ${unknown.join(' ')}. The only one is ${REPLACE}.`);
  if (existsSync(recordFile) && !args.includes(REPLACE)) {
    fail(
      'KaapSpoor already has a signing key, recorded in android/signing-cert.sha256, so none was created. ' +
        'Restore the key and its properties from your backup.\n' +
        'Only if that key is lost for good and no phone has the app: ' +
        `npm run android:key -- ${REPLACE}`
    );
  }

  const props = keystorePropertiesPath();
  const dir = dirname(props);
  const store = join(dir, 'kaapspoor-test.jks');
  for (const file of [props, store]) {
    if (existsSync(file)) {
      fail(`${file} already exists, so nothing was changed. If its other half is missing, restore that from your backup.`);
    }
  }

  const jdk = findJdk();
  const keytool = join(jdk, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool');
  mkdirSync(dir, { recursive: true });

  // The password goes to keytool in the environment, never on its command line,
  // where any process could read it.
  const password = randomBytes(24).toString('base64url');
  const env = { ...process.env, KAAPSPOOR_KEY_PASSWORD: password };
  // Ctrl-C stops keytool, and then this run tidies up after itself below.
  process.on('SIGINT', () => {});

  let fingerprint = '';
  try {
    createKeyPair(props, store, password, (newStore, newProps) => {
      const made = spawnSync(
        keytool,
        [
          '-genkeypair',
          '-keystore', newStore,
          '-storetype', 'PKCS12',
          '-alias', 'kaapspoor',
          '-keyalg', 'RSA',
          '-keysize', '4096',
          '-validity', '36500',
          '-dname', 'CN=KaapSpoor',
          '-storepass:env', 'KAAPSPOOR_KEY_PASSWORD',
          '-keypass:env', 'KAAPSPOOR_KEY_PASSWORD'
        ],
        { stdio: 'inherit', env }
      );
      if (made.status !== 0) throw new Error('keytool could not create the key');
      const cert = spawnSync(
        keytool,
        ['-exportcert', '-keystore', newStore, '-alias', 'kaapspoor', '-storepass:env', 'KAAPSPOOR_KEY_PASSWORD'],
        { env }
      );
      if (cert.status !== 0) throw new Error('the new key could not be read back');
      fingerprint = createHash('sha256').update(cert.stdout).digest('hex');

      // Best effort: only this user may read them. The key is just as good without.
      if (process.platform === 'win32') {
        const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
        for (const file of [newProps, newStore]) {
          const r = spawnSync('icacls', [file, '/inheritance:r', '/grant:r', `${user}:F`], { stdio: 'ignore' });
          if (r.status !== 0) console.warn(`Could not limit ${file} to your user.`);
        }
      }
    });
  } catch (e) {
    fail(`No key was created, and nothing was kept: ${e instanceof Error ? e.message : e}`);
  }

  console.log(`\nCreated the signing key:\n  ${store}\n  ${props}`);
  // The record is not rewritten here: that is only right when no phone has the
  // app, which this cannot know.
  const problem = fingerprintProblem(existsSync(recordFile) ? readFileSync(recordFile, 'utf-8') : null, fingerprint);
  if (problem) {
    console.warn(`\n${problem}`);
    return;
  }
  console.log(`
Back up BOTH files now, somewhere other than this computer. The second holds the
key's password. Without them no build can update the app on your phone, and
uninstalling it deletes the hikes logged there.

Record the key in android/signing-cert.sha256, which the build needs:
  ${fingerprint}`);
}

if (basename(process.argv[1] ?? '') === 'android-key.mjs') main();
