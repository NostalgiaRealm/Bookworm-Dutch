# Additional platform validation

## Version 2.1.0

[Android performance](validation-2.1.0/android.md), [both browser editions](validation-2.1.0/browser.json) and [desktop packages](validation-2.1.0/desktop.md). See the [release checks](validation-2.1.0/README.md) for scope. Earlier sections below are historical.

## Version 2.0.0, December 13, 2026

See [recompilation checks](recompilation.md) for results from the 2.0 web build and Electron runtime. The archived reports below document the 1.x release.

## Version 1.x

This workstation runs Fedora Linux. No physical Android or iOS device was connected during the initial `adb devices -l` inventory. The existing Android SDK and Medium Phone API 36.1 virtual device were available, so the test used that emulator with `-read-only -no-snapshot -no-snapshot-save`. Its temporary changes are discarded when it exits; no operating system was installed.

Android 16 / API 36 with Chrome 153.0.8010.36 passed the UI diagnostic in `android-validation.json`: a real touch-drag selected adjacent tiles, a valid Dutch word increased the score, and the same board and score survived rotation and page reload. All 52 targets fit both 411×914 portrait and 914×411 landscape viewports, measuring at least 56.50 and 48.85 CSS pixels respectively. Original images, music, Vorbis effects and MP3 effects decoded successfully. Options and backup controls measure at least 50.93 CSS pixels high and remain in the viewport. The native Gboard keyboard reduces the visual viewport to 537.90 CSS pixels; the player-name field remains visible and Enter creates the profile. See `android-portrait.png`, `android-landscape.png`, `android-options.png`, `android-backup.png` and `android-keyboard.png`.

The independently installed WebKitGTK 2.54.1 engine also passed, using an ephemeral browser context and real GDK button input to satisfy its normal audio gesture requirement. No autoplay restriction was disabled. `webkit-validation.json` records gameplay, persistence, 390×844 portrait, 844×390 landscape and both audio formats. This tests WebKit on Linux; it does not substitute for physical iOS Safari testing.

Windows package testing used an isolated Wine prefix on Fedora. See the [October 2026 Windows validation record](windows-validation.md).

The final checks use a static copy of the production `dist/` build to avoid development hot reloads during testing. Reports list the tested JavaScript bundle. Repeat the checks while `npm run preview -- --port 4173` serves the production game:

```sh
# Start the existing emulator without saving changes.
"$HOME/Android/Sdk/emulator/emulator" -avd Medium_Phone_API_36.1 \
  -read-only -no-snapshot -no-snapshot-save -no-window \
  -gpu swiftshader -no-audio -no-boot-anim -port 5580

# In another terminal, open only the local game in Android Chrome.
adb -s emulator-5580 reverse tcp:4173 tcp:4173
adb -s emulator-5580 shell am start -a android.intent.action.VIEW \
  -d http://localhost:4173/ com.android.chrome
adb -s emulator-5580 forward tcp:9229 localabstract:chrome_devtools_remote

# Dismiss Chrome first-run prompts on this disposable emulator, if shown.
npm run test:android

# Requires the already-installed GTK 3 / WebKit2 4.1 Python GI bindings.
GDK_BACKEND=x11 xvfb-run -a npm run test:webkit
```

The Android script resets only the game's local-storage key on the explicitly selected localhost test page. The desktop and WebKit scripts use separate temporary data. None of these checks reads or changes the original game's Wine prefix.
