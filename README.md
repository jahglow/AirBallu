<p align="center"><img src="art/launcher.png" width="104" alt="AirBallu hot air balloon and twin gauges"></p>
<h1 align="center">AirBallu</h1>
<p align="center">A personal Android controller and Huawei Lite watch companion for Ballu ventilation and air conditioning.</p>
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

1. Install the signed APK from [Releases](https://github.com/jahglow/AirBallu/releases). Android 9 or later and an up-to-date System WebView are required. If updating from AirDial, install over the existing app. Uninstalling erases the app’s private data.
2. Keep the official Hommyn app for initial pairing. In AirBallu, sign in with the phone number or email already linked to your account. Choose **Get code** or **Use password**. For an account created with Google, link a phone or email to that profile in Hommyn first.
3. Choose **Server only** to inspect what Hommyn returns, then **Add to AirBallu** to import supported devices. Alternatively use **Devices and rooms → Add device** and paste the full link from Hommyn’s **Settings → Access control → Share**. Treat this link as a password. Adding a local link does not register a new device in the cloud.
4. Open **My home**. On home Wi-Fi allow discovery a few seconds. Check a device’s reported state before changing it. The bridge prefers local connections and can use cloud access with a valid account and device grants. Stale readings do not authorize a write.
5. Give a breezer and AC the same room name to show the measured breezer intake temperature on the AC dial. This sensor is in the air path and may differ from the outdoor weather. Hold and drag a room in **Devices and rooms** to reorder both lists.

For a second phone, use **Backup** or share a password-protected device link. The recipient imports local room names and device keys. Send the password separately. Each phone keeps its own sign-in, location, history and automation choices.

### Using the dial

- Drag the left arc to change fan speed and the right arc to set temperature. In Auto, changing speed keeps the current air path and switches to manual. Changing temperature keeps Auto enabled.
- Speed 9 selects Turbo. It is a mode command, with the heater target left unchanged. The phone shows the countdown when available.
- Tap the center to cycle **Auto → Outdoor air → Recirculation**. AirBallu waits two seconds after the last tap before sending the final choice. The melody button works the same way. **Off → Ocean → Forest → Birds → Fire → Off** skips the silent slot.
- On the AC dial, tap power or select a mode. Changing an off AC’s mode, speed or target can turn it on.
- CO₂ readings turn amber at 800 ppm and red at 1,200 ppm. These are ventilation cues. The chart uses hourly averages and a live endpoint when available. Missing readings leave gaps.

<p align="center"><img src="media/particles.png" width="410" alt="24-hour PM2.5 and PM10 trends with indoor and outdoor series"></p>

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
4. In a separate local checkout, configure the peer identities. Replace the sample values with your registered package and numeric app ID.

```sh
python3 -m pip install 'cryptography>=39'
python3 tools/configure.py --phone-cert /path/phone.cer --watch-cert /path/watch.cer \
  --package com.example.airballu --app-id 123456789
```

5. The script updates local peer configuration. Keep those changes out of commits. Use `watch/` for Russian or run `node tools/english.cjs` after configuring peers and use `watch-en/` for English. A Lite build contains only one language. Android selects English for an English system locale and Russian otherwise.
6. Build and sign the Android APK with the registered key. Open the selected watch project in DevEco Studio with Lite wearable FA support. Configure manual signing and build the entry HAP. Copy the signed HAP to `/sdcard/haps/` and use **DevEco Assistant → Apps** if available for your device.
7. Launch the paired Android build, add a device, choose **Connect watch** and grant access. Open AirBallu on the watch. Compare readings first, then test a small adjustment with the phone locked.

Swipe left from the breezer list to reach the AC list. Tap a room, drag the touchscreen near either edge and tap the center for modes. Swipe left for history and settings, right to go back. The intake and target readings alternate every five seconds. The temperature arc always indicates the target.

## App updates

Open **Settings → App updates**. **GitHub** opens Releases in a browser with your own login. Use this route for the private repository. **Check now** and the optional daily check use the public GitHub Releases API without credentials. A private repository normally returns 404 to anonymous requests. No GitHub token is embedded in the app.

With a public feed, the daily check runs when the phone app opens, at most once in 24 hours. AirBallu asks before downloading the stable release. It checks size, SHA-256, package name, version and signing certificates. Android may ask you to allow installation from AirBallu and always handles the final installation confirmation. Update files are kept in the app cache.

Appliance firmware is separate. The firmware viewer can inspect and save a vendor archive. Install device firmware through the official app.

## Build and test

Use JDK 17, Android SDK 35, Build Tools 35.0.0, Node.js 20+ and the included Gradle wrapper. Set `ANDROID_HOME` or create an ignored `phone/local.properties`. Gradle generates the WebView assets from source using Node.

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
node tests/phone.cjs && node tests/mobile-gauge.cjs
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

### Publishing a release

1. Bump `versionCode` and `versionName` in `phone/app/build.gradle`. Run the tests and commit the source changes to `main`.
2. Build and sign the release locally with the existing Android key. Keep the original application ID for in-place upgrades. Keep an encrypted recovery copy offline.
3. Write English release notes outside Git. Include changes, compatibility and known limitations. Put Android build tools on `PATH` and sign in with GitHub CLI.
4. Run `tools/publish.sh ../AirBallu-0.13.0.apk ../release-notes.md` with the new version’s file name. The script checks the APK and private remote, attaches the SHA-256 to an annotated tag, pushes the tag with the source and uploads the APK to GitHub Releases. Ordinary commits do not publish APKs.

The release script stages the signed APK as a temporary Git blob outside the source tree. It starts the manual **Publish a verified APK** workflow on the private repository. The runner compares the file with the annotated tag, uploads the asset and checks GitHub’s digest before publishing. The runner needs no Android signing key.

**Signing recovery.** Keep the encrypted archive and its corresponding SSH identity in separate secure locations. On a trusted Mac with [age](https://age-encryption.org/) installed, run `tools/recover-signing.sh /path/AirBallu-signing.tar.age ~/.ssh/airballu_recovery`. It checks the original signing certificate and restores the keystore and passphrase under `~/Library/Application Support/AirBallu/signing`. An optional third argument `--github` uses your authenticated GitHub CLI to store two encrypted repository secrets for future signing. Only give workflows you trust access to those secrets. GitHub does not provide a way to export an Actions secret later.

## Scope and credits

AirBallu is an independent personal project. Ballu, Hommyn, Rusklimat and Huawei have no affiliation with or endorsement of this project. Names and logos belong to their respective owners. Keep the repository private unless rights to distribute the branding, dependencies and build configuration have been reviewed.

Use only devices and accounts you are authorized to control. Air quality readings are informational. Keep the manufacturer’s controls available and supervise automation. Cloud APIs and firmware behavior may change.

See [third-party notices](licenses/) for included license texts. The project uses Huawei Wear Engine, Eclipse Paho, Bouncy Castle, work from [ha-syncleo](https://github.com/DeKaN/ha-syncleo) and [ha-rusclimate](https://github.com/he110/ha-rusclimate), and optional data from [Sensor.Community](https://sensor.community/) and [Open-Meteo](https://open-meteo.com/).
