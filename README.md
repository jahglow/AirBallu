<p align="center"><img src="art/launcher.png" width="104" alt="AirBallu hot air balloon and twin gauges"></p>
<h1 align="center">AirBallu</h1>
<p align="center">An unofficial Android controller and Huawei Lite watch companion for Ballu breezers and air conditioners.</p>
<p align="center"><strong>Provided “as is”, without warranty. Use at your own risk.</strong> · <a href="#disclaimer">Disclaimer</a></p>
<p align="center"><a href="https://github.com/jahglow/AirBallu/releases/latest">Download the latest APK</a> · <a href="#set-up-the-watch">Watch setup</a> · <a href="#build-and-test">Build and test</a></p>

AirBallu brings a room’s air readings, fan speed and temperature together on one dial. The phone handles Wi-Fi discovery, optional Hommyn cloud access and local history. The watch asks the phone for data while the watch app is open.

<p align="center">
  <img src="media/home.png" width="31%" alt="Home overview with eight demo devices">
  <img src="media/breezer.png" width="31%" alt="Breezer dial, controls and CO2 history">
  <img src="media/ac.png" width="31%" alt="Split AC power, fan and temperature controls">
</p>

The screenshots use simulated devices. The Android release works on its own. A physical watch requires a separately signed Huawei build and a matching phone build.

## Supported devices

| Device | Hommyn type | Controls and readings |
| --- | --- | --- |
| Ballu ONEAIR ASP-200S with heater | 59 | Outdoor intake, recirculation, Auto, speed 1–8, Turbo, target temperature 5–25 °C, indoor CO₂, PM2.5, intake temperature and filter life |
| Ballu Olympio Legend split AC | 20 | Power, Cool, Heat, Auto, Dry, Fan, fan speed, target temperature and supported louver, light, sound and comfort settings |

Up to four devices of each type can be saved on a phone. Available controls depend on the device and firmware. Other entries in the catalog are references. A catalog entry alone does not provide a working driver.

## Start on Android

AirBallu follows the phone’s primary system language automatically. Russian selects Russian, including regional variants. All other languages select English. Room names stay as you entered them.

1. Install the signed APK from [Releases](https://github.com/jahglow/AirBallu/releases). Android 9 or later and an up-to-date System WebView are required. If updating from AirDial, install over the existing app. Uninstalling erases the app’s private data.
2. Keep the official Hommyn app for initial pairing. In AirBallu, sign in with the phone number or email already linked to your account. Choose **Get code** or **Use password**. For an account created with Google, link a phone or email to that profile in Hommyn first.
3. Choose **Server only** to inspect what Hommyn returns, then **Add to AirBallu** to import supported devices. Alternatively use **Devices and rooms → Add device** and paste the full link from Hommyn’s **Settings → Access control → Share**. Treat this link as a password. Adding a local link does not register a new device in the cloud.
4. Open **My home**. On home Wi-Fi allow discovery a few seconds. Check a device’s reported state before changing it. The bridge prefers local connections and can use cloud access with a valid account and device grants. Stale readings do not authorize a write.
5. Give a breezer and AC the same room name to show the measured breezer intake temperature on the AC dial. This sensor is in the air path and may differ from the outdoor weather. Hold and drag a room in **Devices and rooms** to reorder both lists.

For a second phone, use **Backup** or share a password-protected device link. The recipient imports local room names and device keys. Send the password separately. Each phone keeps its own sign-in, location, history and automation choices.

### Using the dial

- Drag the left arc to change fan speed and the right arc to set temperature. In Auto or Night, selecting speed 1–8 switches to Manual and preserves the reported air path. Changing temperature keeps Auto enabled.
- Speed 9 selects Turbo. It is a mode command, with the heater target left unchanged. The phone shows the countdown when available.
- Tap the center to cycle **Auto → Outdoor air → Recirculation**. AirBallu waits two seconds after the last tap before sending the final choice. The melody button works the same way. **Off → Ocean → Forest → Birds → Fire → Off** skips the silent slot.
- On the AC dial, tap power or select a mode. Changing an off AC’s mode, speed or target can turn it on.
- CO₂ readings turn amber at 800 ppm and red at 1,200 ppm. These are ventilation cues. Chart labels show two-digit local hours on a 24-hour clock. The chart uses hourly averages and a live endpoint when available. Missing readings leave gaps.

<p align="center"><img src="media/particles.png" width="410" alt="24-hour PM2.5 and PM10 trends with indoor and outdoor series"></p>

### Device schedules on Android

Open a breezer or split AC and tap **Schedule** above the chart. Choose **Add schedule**, set the device’s local time and select individual days, weekdays, weekends or daily. With no days selected the timer runs once. Select a mode or **Turn off** and save. Use two entries for a start and a stop time. Tap a row to edit or delete it. Its switch pauses or enables the entry without removing it.

These are native device timers. AirBallu reads and writes them over the existing local or cloud connection. They do not require a separate Android alarm or a running watch. Other controllers can change the same entries. AirBallu waits for a matching device report after a write. If confirmation is missing, check the device or Hommyn before adding another entry. Unsupported entries are left untouched. Firmware compatibility still needs physical testing.

### History, battery and privacy

The phone aims to sample every five minutes. Android sleep and vendor battery policies can delay collection. On realme, allow background activity and check **Overnight readings** and **Diagnostics**. The watch stops requesting data when hidden. **CO₂ automation** starts disabled. Enable it on only one phone per household to avoid conflicting commands.

Outdoor data is optional. An address goes to Android’s geocoder. Coordinates skip this lookup. Sensor.Community receives an area bounding box. The nearest recent outdoor sensor within 30 km can supply particulate readings. If enabled, Open-Meteo / CAMS can supply model estimates using rounded coordinates. These services do not measure outdoor CO₂ for this app.

## Set up the watch

<p align="center">
  <img src="media/watch-list.png" width="23%" alt="Round watch room list">
  <img src="media/watch-dial.png" width="23%" alt="Round watch dial">
  <img src="media/watch-history.png" width="23%" alt="Round watch 24-hour air history">
  <img src="media/fit-dial.png" width="21%" alt="Rectangular watch dial">
</p>

The project includes WATCH GT 6 Pro (466 × 466) and WATCH FIT 4 (408 × 480) layouts. Both are exercised in the browser simulator. Physical installation, touch-coordinate support and background delivery depend on the watch firmware, region and Huawei permissions.

1. Pair the watch in Huawei Health. Install HMS Core if required on your phone. Confirm that HUAWEI DevEco Assistant can see the watch, show **Apps** and provide its debug identifier.
2. Register an Android application in AppGallery Connect. Record its app ID and the SHA-256 fingerprint of the **actual Android signing certificate**. Request the basic device and messaging permissions in [Wear Engine](https://developer.huawei.com/consumer/en/doc/connectivity-Guides/applying-wearengine-0000001050777982).
3. Register the matching Lite wearable app and obtain a watch signing certificate and device-specific debug profile. Keep private keys outside the repository. Export the two **public** certificates.
4. In a separate local checkout, configure the peer identities. Keep the installed APK's package `io.airdial.remote.personal` and signing certificate. Register the watch separately as `io.airballu.watch`. Set `HUAWEI_ANDROID_APP_ID` to the numeric AppGallery Connect ID of the Android app. Recheck the watch public key before switching from debug to release signing.

```sh
python3 -m pip install 'cryptography>=39'
python3 tools/configure.py --phone-cert /path/phone.cer --watch-cert /path/watch.cer \
  --package io.airdial.remote.personal --watch-package io.airballu.watch \
  --app-id "$HUAWEI_ANDROID_APP_ID"
```

5. Keep local peer configuration out of commits. Run `node tests/watch-i18n.cjs` and `node tools/watch-i18n.cjs` in the Git checkout. Open the generated `watch-auto/` project **before** configuring watch signing. It reads the watch language when the page appears and selects Russian for Russian locales and English otherwise. The generator preserves room names. Huawei stopped maintaining `@system.configuration` at API 7. A native `$t` fallback covers runtime failures. This has been tested with simulated locales. If the compiler rejects the legacy import, use `watch/` for Russian or generate `watch-en/` with `node tools/english.cjs`.
6. Run `bash tools/build-watch.sh --check watch-auto` to check for the matching command-line tools. After installing the correct Huawei SDK, `bash tools/build-watch.sh --build watch-auto` requests a debug HAP. The output still needs a valid certificate and device profile. See [Lite installation](https://developer.huawei.com/consumer/en/doc/harmonyos-guides-V2/run_fitnesswatch-0000001054134240-V2) and [manual signing](https://developer.huawei.com/consumer/en/doc/distribution/app/agc-help-harmonyos-debugapp-manual-0000001177608893). Huawei describes installation on a Huawei phone. Verify the installer on other Android devices.
7. Build and sign the Android APK with the registered key. Open the selected watch project in DevEco Studio with Lite wearable FA support. Configure manual signing and build the entry HAP. Copy the signed HAP to `/sdcard/haps/` and use **DevEco Assistant → Apps** if available for your device.
8. Launch the paired Android build, add a device, choose **Connect watch** and grant access. Open AirBallu on the watch. Compare readings first, then test a small adjustment with the phone locked.

Swipe left from the breezer list to reach the AC list. Tap a room, drag the touchscreen near either edge and tap the center for modes. Swipe left for history and settings, right to go back. The intake and target readings alternate every five seconds. The temperature arc always indicates the target.

## App updates

Open **Settings → App updates**. **GitHub** opens Releases in a browser with your own login. Use the browser for a private repository. **Check now** and the optional daily check use the public GitHub Releases API without credentials. A private repository normally returns 404 to anonymous requests. No GitHub token is embedded in the app.

With a public feed, the daily check runs when the phone app opens, at most once in 24 hours. AirBallu asks before downloading the stable release. It checks size, SHA-256, package name, version and signing certificates. Android may ask you to allow installation from AirBallu and always handles the final installation confirmation. Update files are kept in the app cache.

For paired builds from this source, the updater also compares the signed Huawei pairing identity. It blocks installation of an APK that would drop or change the registered watch connection. Direct installs outside AirBallu bypass this compatibility check. Preserve the same Huawei app ID and watch signing key for routine upgrades.

Appliance firmware is separate. The firmware viewer can inspect and save a vendor archive. Install device firmware through the official app.

## Build and test

Use JDK 21, Android SDK 35, Build Tools 35.0.0, Node.js 20+ and the included Gradle wrapper. Set `ANDROID_HOME` or create an ignored `phone/local.properties`. Gradle generates the WebView assets from source using Node.

```sh
cd phone
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
./gradlew -Pandroid.useAndroidX=true -PgestureTests :app:testDebugUnitTest \
  --tests '*RoomDragTest' --tests '*BackgroundTest' --tests '*SettingsTest'
```

The debug APK is written to `phone/app/build/outputs/apk/debug/`. A debug key cannot update the personal release APK. Export an encrypted backup before trying a different application identity.

The optional MQTT bridge reads its client configuration at build time. Set `AIRDIAL_HA_CLOUD` to an authorized local copy of `custom_components/rusclimate/api/cloud.py` from [ha-rusclimate](https://github.com/he110/ha-rusclimate). Leave it unset for a build without the cloud broker. Keep all user credentials, grants and signing materials outside Git.

For offline previews and UI checks, run these commands from the repository root. Set `CHROME` to a Chromium executable or use `/usr/bin/chromium`.

```sh
node tools/phone.cjs
node tests/watch.cjs
npm install --no-save --package-lock=false playwright
node tests/phone.cjs && node tests/mobile-gauge.cjs && node tests/mobile-schedules.cjs
node tests/mobile-view.cjs && node tests/view.cjs && node tests/english.cjs
node tools/screenshots.cjs
```

Open `AirBallu-Android-en.html`, `AirBallu-en.html` or `AirBallu-Fit4-en.html` for a local simulation. Omit `-en` for Russian. To regenerate icons after artwork changes, install `sharp` and run `node tools/launcher.cjs`.

### Changing the project

| Location | Responsibility |
| --- | --- |
| `phone/app/src/main/java/io/airdial/remote/` | Android service, storage, local protocol, cloud access, automation, history and release checks |
| `watch/entry/src/main/js/MainAbility/` | Lite lifecycle, shared controller, gestures and watch layout |
| `tools/mobile/` | Mobile templates, English labels and device catalog |
| `tests/` and `phone/app/src/` | Browser, protocol, lifecycle and Android UI tests |

Keep device rules in the shared controller and protocol classes. Test new capabilities against synthetic device frames before enabling writes. Add indicators to the shared fixtures and check both screen sizes. Keep unsupported commands disabled and remove identifiers from test reports.

### Building with GitHub Actions

[Build Android](https://github.com/jahglow/AirBallu/actions/workflows/build-android.yml) runs on relevant changes to `main`, or manually with **Run workflow**. The Linux runner uses JDK 21, checks the pinned public connector, runs the watch tests, Android 16 UI tests, Java tests and lint, then assembles an unsigned APK. A new build cancels a superseded one. README-only edits, phone update checks and pull requests do not start a build.

The build job has read-only repository access. It receives no signing key. Its `AirBallu-unsigned` artifact is kept for seven days and contains the unsigned phone APK, source revision and SHA-256. For installation, use a signed APK from [Releases](https://github.com/jahglow/AirBallu/releases). The cloud build covers the generic phone app. Use a configured local build for Wear Engine pairing.

### Publishing a release

1. Increase `versionCode` and `versionName` in `phone/app/build.gradle`. Keep the original application ID and signing certificate. Push reviewed changes to `main` and wait for **Build Android** to succeed.
2. On the exact same commit, use Python 3 and GitHub CLI to retrieve the verified build from the repository root. Replace `RUN_ID` with the numeric ID in the Actions run URL. The helper verifies the run, revision, archive digest and APK checksum. If access to the download redirect is blocked, download the original ZIP from the same Actions run and use `python3 tools/fetch-build.py RUN_ID /path/AirBallu-unsigned.zip`. Keep the ZIP intact. For a local Android build use `cd phone && ./gradlew :app:assembleRelease` and set `apk` to `phone/app/build/outputs/apk/release/app-release-unsigned.apk` after returning to the root.
3. Put Android Build Tools 35 on `PATH`, sign in with GitHub CLI as the owner and write English release notes outside Git. Include compatibility, the watch pairing status and a short as-is notice. Use one signing method per release.

```sh
apk=$(python3 tools/fetch-build.py RUN_ID) || exit 1
```

**Local signing** keeps the key on your computer. Restore the original key on your Mac first. Set `AIRBALLU_SIGNING_DIR` only if you use a different secure directory. Substitute the current version in the file name.

```sh
tools/sign-apk.sh "$apk"
tools/publish.sh ../AirBallu-0.14.0.apk ../release-notes.md
```

**Optional GitHub signing** requires both Actions secrets described below. An authorized agent can submit the verified APK from a clean checkout without receiving the private key.

```sh
tools/publish.sh --sign-in-actions "$apk" ../release-notes.md
```

The script pins the repository ID, annotates the tag with the input checksum, pushes the tag with the source, stages a temporary Git blob and creates a draft. The owner starts a manual [workflow](.github/workflows/publish-apk.yml) on `main` through the script. It checks the source revision, APK hash and package, signs only when requested and verifies the original certificate. The published SHA-256 covers the **signed** APK. Check the draft and run logs before retrying any failed release. Ordinary pushes and pull requests do not start a release.

**Signing recovery.** Keep the encrypted archive and its corresponding SSH identity in separate secure locations. On a trusted Mac with [age](https://age-encryption.org/) and OpenSSL 3 installed, run `tools/recover-signing.sh /path/AirBallu-signing.tar.age ~/.ssh/airballu_recovery`. It checks the certificate and restores the keystore and passphrase under `~/Library/Application Support/AirBallu/signing`. Only the public certificate fingerprint belongs in the source.

Appending `--github` to the recovery command stores `AIRBALLU_SIGNING_P12_B64` and `AIRBALLU_SIGNING_PASSWORD` as encrypted repository Actions secrets. Anyone able to change privileged workflows may be able to access those secrets. Restrict write access, require review of workflow changes and keep the offline backup. GitHub does not offer a way to export saved secrets.

## Disclaimer

AirBallu is an independent project. Ballu, Hommyn, Rusklimat and Huawei have no affiliation with this project and do not endorse it. All names and logos belong to their respective owners.

The software, including the Android APK, watch app and automation features, is provided **“as is”**, without any express or implied warranty. Use it at your own risk. To the extent permitted by law, the authors and contributors accept no liability for loss or damage resulting from its use.

Use only devices and accounts you are authorized to control. Air readings are informational. Connections can fail, readings can become stale and commands may arrive late. Supervise automation, keep the manufacturer’s controls available and never rely on AirBallu for safety-critical ventilation or heating.

## Credits

Review brand, service and dependency terms before redistribution.

See [third-party notices](licenses/) for included license texts. The project uses Huawei Wear Engine, Eclipse Paho, Bouncy Castle, work from [ha-syncleo](https://github.com/DeKaN/ha-syncleo) and [ha-rusclimate](https://github.com/he110/ha-rusclimate), and optional data from [Sensor.Community](https://sensor.community/) and [Open-Meteo](https://open-meteo.com/).
