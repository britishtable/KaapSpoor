import { describe, it, expect } from 'vitest';
import { deviceToInstallOn, fingerprintProblem, javaMajor, keyProblem } from './android.mjs';

const COMPLETE = [
  '# the KaapSpoor test key',
  'storeFile=C:/Users/me/.kaapspoor/kaapspoor-test.jks',
  'storePassword=not-a-real=password',
  'keyAlias=kaapspoor',
  'keyPassword=not-a-real=password',
  ''
].join('\n');

describe('keyProblem', () => {
  it('is null for complete properties and a store file that exists', () => {
    expect(keyProblem(COMPLETE, true)).toBeNull();
    expect(keyProblem(COMPLETE.replaceAll('\n', '\r\n'), true)).toBeNull();
  });

  it('names npm run android:key when there are no properties', () => {
    expect(keyProblem(null, false)).toContain('npm run android:key');
    expect(keyProblem(null, true)).toContain('npm run android:key');
  });

  it.each(['storeFile', 'storePassword', 'keyAlias', 'keyPassword'])(
    'names %s and npm run android:key when it is missing or empty',
    (field) => {
      for (const props of [
        COMPLETE.replace(new RegExp(`^${field}=.*\n`, 'm'), ''),
        COMPLETE.replace(new RegExp(`^${field}=.*$`, 'm'), `${field}= `),
        COMPLETE.replace(new RegExp(`^${field}=`, 'm'), `#${field}=`)
      ]) {
        const problem = keyProblem(props, true);
        expect(problem).toContain(field);
        expect(problem).toContain('npm run android:key');
      }
    }
  );

  it('says to restore the key from a backup when only the store file is gone', () => {
    const problem = keyProblem(COMPLETE, false);
    expect(problem).toContain('restore it from your backup');
    expect(problem).toContain('C:/Users/me/.kaapspoor/kaapspoor-test.jks');
    // A new key could not update the installed app, so nothing may suggest one.
    expect(problem).not.toContain('npm run android:key');
  });

  it('never repeats a password', () => {
    for (const [props, exists] of [
      [COMPLETE, false],
      [COMPLETE.replace(/^keyAlias=.*\n/m, ''), true]
    ] as const) {
      expect(keyProblem(props, exists)).not.toContain('not-a-real');
    }
  });
});

describe('fingerprintProblem', () => {
  const RECORDED = 'ab'.repeat(32);
  const OTHER = 'cd'.repeat(32);

  it('is null when the key is the recorded one, or none is recorded', () => {
    expect(fingerprintProblem(RECORDED, RECORDED)).toBeNull();
    expect(fingerprintProblem(`${RECORDED}
`, RECORDED)).toBeNull();
    expect(fingerprintProblem(null, OTHER)).toBeNull();
  });

  it('gives both fingerprints, and when the recorded one may be changed', () => {
    const problem = fingerprintProblem(`${RECORDED}
`, OTHER);
    expect(problem).toContain(RECORDED);
    expect(problem).toContain(OTHER);
    expect(problem).toContain('signing-cert.sha256');
    expect(problem).toContain('only if no phone has the app');
  });
});

describe('deviceToInstallOn', () => {
  const HEADER = 'List of devices attached\n';

  it('is the only connected device', () => {
    expect(deviceToInstallOn(`${HEADER}R58N12ABCDE\tdevice\n\n`)).toBe('R58N12ABCDE');
    expect(deviceToInstallOn(`${HEADER}emulator-5554\tdevice\r\n\r\n`)).toBe('emulator-5554');
  });

  it('is null with none, several, or one that has not allowed this computer', () => {
    expect(deviceToInstallOn(`${HEADER}\n`)).toBeNull();
    expect(deviceToInstallOn(`${HEADER}a\tdevice\nb\tdevice\n`)).toBeNull();
    expect(deviceToInstallOn(`${HEADER}a\tunauthorized\n`)).toBeNull();
    expect(deviceToInstallOn(`${HEADER}a\tdevice\nb\tunauthorized\n`)).toBeNull();
    expect(
      deviceToInstallOn(`* daemon not running; starting now at tcp:5037\n${HEADER}a\tdevice\n`)
    ).toBe('a');
  });
});

describe('javaMajor', () => {
  it('reads the major version from a JDK release file', () => {
    expect(javaMajor('IMPLEMENTOR="JetBrains s.r.o."\nJAVA_VERSION="21.0.8"\n')).toBe(21);
    expect(javaMajor('JAVA_VERSION="23.0.2"\n')).toBe(23);
    expect(javaMajor('JAVA_VERSION="1.8.0_401"\n')).toBe(8);
    expect(javaMajor('')).toBeNull();
  });
});
