// Create the one key every KaapSpoor test build is signed with.
// Run once, as `npm run android:key`. It never overwrites anything: a second
// key could not update an app installed with the first.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fail, findJdk, keystorePropertiesPath } from './android.mjs';

const props = keystorePropertiesPath();
const dir = dirname(props);
const store = join(dir, 'kaapspoor-test.jks');

for (const file of [props, store]) {
  if (existsSync(file)) {
    fail(`${file} already exists, so nothing was changed. If its other half is missing, restore that from your backup.`);
  }
}

const jdk = findJdk();
mkdirSync(dir, { recursive: true });

// The password goes to keytool in the environment, never on its command line,
// where any process could read it.
const password = randomBytes(24).toString('base64url');
writeFileSync(
  props,
  [
    `storeFile=${store.replaceAll('\\', '/')}`,
    `storePassword=${password}`,
    'keyAlias=kaapspoor',
    `keyPassword=${password}`,
    ''
  ].join('\n'),
  { flag: 'wx', mode: 0o600 }
);

const made = spawnSync(
  join(jdk, 'bin', process.platform === 'win32' ? 'keytool.exe' : 'keytool'),
  [
    '-genkeypair',
    '-keystore', store,
    '-storetype', 'PKCS12',
    '-alias', 'kaapspoor',
    '-keyalg', 'RSA',
    '-keysize', '4096',
    '-validity', '36500',
    '-dname', 'CN=KaapSpoor',
    '-storepass:env', 'KAAPSPOOR_KEY_PASSWORD',
    '-keypass:env', 'KAAPSPOOR_KEY_PASSWORD'
  ],
  { stdio: 'inherit', env: { ...process.env, KAAPSPOOR_KEY_PASSWORD: password } }
);
if (made.status !== 0 || !existsSync(store)) {
  // Written a moment ago by this run, and no key uses it.
  rmSync(props);
  fail('keytool could not create the key, so nothing was kept.');
}

// Best effort: only this user may read them. The key is just as good without.
if (process.platform === 'win32') {
  const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  for (const file of [props, store]) {
    const r = spawnSync('icacls', [file, '/inheritance:r', '/grant:r', `${user}:F`], { stdio: 'ignore' });
    if (r.status !== 0) console.warn(`Could not limit ${file} to your user.`);
  }
}

console.log(`
Created the signing key:
  ${store}
  ${props}

Back up BOTH files now, somewhere other than this computer. The second holds the
key's password. Without them no build can update the app on your phone, and
uninstalling it deletes the hikes logged there.`);
