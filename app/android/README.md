# Spoorsny for Android

The website, bundled into an app by Capacitor. Run the commands from `app/`.

Needs Android Studio, for its JDK 21 and the Android SDK (platform 36), and the fonts, route data and
map tiles in `app/static/`. `npm run android` stops and says so when something is missing.

## Maps are not inside the app

The app carries routes and write-ups but no maps, which keeps it near 11 MB. With signal it reads each
region's map from `https://spoorsny.app/tiles/`. A hiker downloads the regions they want under
Settings, Downloaded maps; those are kept in the app's own storage and work with no signal. The
build still needs the tiles in `app/static/tiles/`, only to write `data/tile-regions.json`, the list
of each region's files, sizes and version (`npm run tiles:manifest`). The site publishes the same
list, and a downloaded region whose version differs from the site's is offered an update. A region
must therefore be on the site before an app that lists it is released.

## The signing key

Spoorsny has one signing key, in two files outside the repo:

- `~/.kaapspoor/kaapspoor-test.jks`, the key
- `~/.kaapspoor/keystore.properties`, where the key is and its password

Every build, debug or release, is signed with this key. On a second computer, copy both files across.

**Back both files up now**, somewhere other than this computer, such as a password manager. Android only
updates an app with a build signed by the same key. If either file is lost, the only way to install a new
build is to uninstall the app, which deletes the hikes logged on the phone. That is also why the build
stops when the key is missing, rather than making another.

The build also refuses any other key. `android/signing-cert.sha256` records the SHA-256 of the right key's
public certificate, which is not a secret. Build with `npm run android`: the build refuses Android Studio's
Generate Signed App Bundle or APK, which signs with whatever key it is given.

`npm run android:key` made the key, and refuses to make another while one is recorded. Only if the key is
lost for good and no phone has the app: `npm run android:key -- --replace-recorded-key`, then put the
fingerprint it prints in `signing-cert.sha256`, and back up the new pair. It never overwrites either file.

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

## From KaapSpoor to Spoorsny

The app was called KaapSpoor, with the id `za.kaapspoor.app`; it is now Spoorsny, `za.spoorsny.app`.
Android treats a new id as a new app, so the first Spoorsny build installs beside KaapSpoor, not over it,
and starts with nothing logged. KaapSpoor keeps its hikes and its recorded track until it is uninstalled.
To carry the journal across, use Settings, Export my data in KaapSpoor, then Settings, Import in Spoorsny.
A recorded track can only be exported, as a GPX file; Spoorsny cannot load one back. The signing key, its
folder `~/.kaapspoor/` and `KAAPSPOOR_KEYSTORE_PROPERTIES` keep their names.

## Send the APK by hand

`npm run android` with no phone connected, then send
`android/app/build/outputs/apk/release/app-release.apk`. Opening it on the phone asks once to allow
installing from that app.

## Version numbers

The version code is the number of commits, so each build installs over the last one.

**On an emulator only**, `./gradlew :app:assembleDebug -PversionCodeOverride=<n>` from `android/`, with
`JAVA_HOME` set to a JDK 21, builds another number, to try an update without a commit. Never install one
on a phone: a high number blocks every later normal build, and the only way out, uninstalling, deletes
the hikes.
