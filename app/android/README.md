# KaapSpoor for Android

The website, bundled into an app by Capacitor. Run the commands from `app/`.

Needs Android Studio, for its JDK 21 and the Android SDK (platform 36), and the map tiles, fonts and
route data in `app/static/`. `npm run android` stops and says so when something is missing.

## First time: the signing key

    npm run android:key

This creates two files outside the repo, and refuses if either already exists:

- `~/.kaapspoor/kaapspoor-test.jks`, the key
- `~/.kaapspoor/keystore.properties`, where the key is and its password

Every build, debug or release, is signed with this key. Run it once, ever: on a second computer, copy
both files across instead.

**Back both files up now**, somewhere other than this computer, such as a password manager. Android only
updates an app with a build signed by the same key. If either file is lost, the only way to install a new
build is to uninstall the app, which deletes the hikes logged on the phone. That is also why the build
stops when the key is missing, rather than making another.

The build also refuses any other key. `android/signing-cert.sha256` records the SHA-256 of the right key's
public certificate, which is not a secret. Change it only if no phone has the app, such as when the first
key was lost before anything was installed: take the new value from the warning `npm run android:key` prints.

To restore: put both files back in `~/.kaapspoor/`. If the home folder has moved, correct `storeFile` in
`keystore.properties` (a full path, with forward slashes). To keep the properties somewhere else, set
`KAAPSPOOR_KEYSTORE_PROPERTIES` to the file's full path.

## Install over USB

1. On the phone: Settings, About phone, tap Build number seven times. Then in Developer options, turn on
   USB debugging.
2. Plug it in, unlock it, and allow this computer.
3. `npm run android`, or `npm run android -- --debug` for a build Chrome can inspect at
   `chrome://inspect`.

It builds the app and installs it over the one already there, keeping its hikes. With no phone, or
several, it prints where the APK is instead. If the install fails, don't uninstall the app to get round it.

## Send the APK by hand

`npm run android` with no phone connected, then send
`android/app/build/outputs/apk/release/app-release.apk`. Opening it on the phone asks once to allow
installing from that app.

## Version numbers

The version code is the number of commits, so each build installs over the last one. To try an update
without a commit: `./gradlew :app:assembleRelease -PversionCodeOverride=<n>` from `android/`, with
`JAVA_HOME` set to a JDK 21. Android won't go back to a lower number without an uninstall.
