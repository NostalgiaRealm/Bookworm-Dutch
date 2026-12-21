# Bookworm Dutch 2.1.0 desktop checks

On 21 December 2026 the final 2.1.0 Linux tar archive, Linux AppImage in extraction mode and Windows ZIP under Wine 11.23 passed ten offline launches in total. Each of five fresh starts was followed by a full exit and a restart with the saved player. This report covers the Linux host checks. See the [native results](#native-windows-and-macos-results) for Windows and macOS.

## Windows startup regression

With the [2.0.1 Windows ZIP](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.0.1) in a fresh Wine 11.23 prefix, the desktop stayed black from the first capture at 0.2 seconds through the last at 30 seconds. The expected Dutch title never appeared. There was no click or focus change to force a repaint. The previous [Wine diagnostic](../windows-validation.md) had used extra command-line switches.

The same 2.0.1 archive reached the title on both launches at the 1.5-second sample with `--bookworm-wine-protocol --disable-direct-composition --disable-gpu-compositing`. Input, audio and resume then worked. That comparison tested the switches together and did not isolate a single failing component.

In 2.1.0 the [Electron host](../../electron/main.cjs) automatically selects the file protocol adapter and changes compositing when Windows reports both Wine environment markers. The save origin remains `app://bookworm`. The renderer sandbox and context isolation remain enabled. Native Windows keeps its usual defaults. Each retest below used the extracted `Bookworm Dutch.exe` without any compatibility or diagnostic switches.

## Final offline results

The [offline run data](offline.json) identifies each archive and the measurements from the two launches. The packaged Linux app also passed the internal diagnostic with fixture imports and exports, tutorial, scores, level-up and game over.

Each row used a separate profile. Each Windows row also used its own new 64-bit Wine prefix. Both values in a pair are in fresh / returning order. Timing is the elapsed time from process launch to the first sampled title image. The test required a second match before input.

| Package | First title, seconds | Recorded audio RMS | Saved player and board | Result |
|---|---:|---:|---|---|
| Linux x64 tar.gz | 0.5 / 0.5 | 2262.2 / 1629.6 | Match | Pass |
| Linux x86-64 AppImage | 1.0 / 1.0 | 2213.7 / 1601.1 | Match | Pass |
| Windows x64 ZIP, Wine run 1 | 1.5 / 1.5 | 2211.4 / 1488.7 | Match | Pass |
| Windows x64 ZIP, Wine run 2 | 1.5 / 1.5 | 2196.2 / 1482.2 | Match | Pass |
| Windows x64 ZIP, Wine run 3 | 1.5 / 1.5 | 2180.9 / 1474.7 | Match | Pass |

The [launch test](../../scripts/check-desktop-launch.py) used a private 1100 × 850 Xvfb desktop and a network namespace with only loopback. It captured the desktop before launch and at timed intervals before sending keyboard or mouse input. It then created a player, entered Classic mode, checked the tutorial and board artwork, selected a tile, returned to the menu, saved and exited. On relaunch it resumed the game and exercised selection again. The sampled player-name and board regions were pixel-identical before and after each restart. Every process exited with status zero.

A private output monitor recorded a non-silent signal on every launch. The table gives root mean square amplitude in signed 16-bit PCM units across each run. This checks audio output as a whole. It does not distinguish individual effects or measure speaker volume. Wine logged network lookup and socket failures in the offline environment, unavailable DRI3 acceleration and some COM and pen-device warnings. No GPU process failure was detected in the logs. The broader [gameplay checks](../functional-parity.md) cover word submission and progression.

## Final archive verification

Node.js 24.13.1, Electron 44.9.2, Electron Builder 26.15.3 and Vite 8.3.4 produced the release on Linux x86-64. All 119 unit tests passed, with zero skipped. The archive verifier compared 382 bundled files and metadata entries. All desktop builds contained an identical `app.asar` with SHA-256 `af89b2c5b6be8d8d1408392b2a3276be05f98b2717fb138e36efaaf6da17b3fe`.

- The Linux tar archive and Windows ZIP each matched all 72 staged files. The verifier checked the executable bit in the tar archive and extracted the embedded ASAR from the AppImage. The AppImage launch used `--appimage-extract-and-run`. The FUSE mount path was untested here.
- The Apple silicon and Intel ZIPs each matched 280 staged entries including 14 symbolic links. Both declare macOS 13.0 as their minimum system version. Each contained 14 Mach-O files with the expected architecture. The static checks verified ad-hoc signatures, resource hashes, entitlements, 42 special slots and 10 nested code links per build. They checked 54,523 code pages on arm64 and 55,775 on x64. These builds have no Developer ID or notarization. Linux inspection does not establish Gatekeeper acceptance or execution on a Mac.
- All ZIP members passed CRC checks. The web ZIP included both editions and matched 753 staged files. The [release checksums](SHA256SUMS) identify the exact archives. Each offline test recorded and matched its archive's SHA-256.

## Reproduce

Follow the [build and test prerequisites](../builds.md), select Wine 11.23 on PATH and run the following separately on Linux. For the original failure case, keep the 2.0.1 Windows ZIP in the release directory and add `--version 2.0.1` to a Wine invocation.

```sh
npm run dist:all
npm run verify:release
python3 scripts/check-desktop-launch.py tar
python3 scripts/check-desktop-launch.py appimage
python3 scripts/check-desktop-launch.py wine
python3 scripts/check-desktop-launch.py wine
python3 scripts/check-desktop-launch.py wine
```

The launch script records screenshots, audio samples, logs and a JSON report in a new directory for each run. The test uses disposable storage and leaves existing profiles alone.

## Native Windows and macOS results

The [native workflow](https://github.com/NostalgiaRealm/Bookworm-Dutch/actions/runs/50768403170) downloaded the release ZIPs from GitLab, checked each SHA-256 and verified both extracted Mac bundles with `codesign --verify --deep --strict`. Each platform launched its signed or packaged application twice with an isolated profile. All started fullscreen, toggled out and back with F11, accepted a word, handled Escape within fullscreen, restored the exact saved board after exit and accepted the next word. See the [native results](native-desktop.json) and [input driver](../../scripts/check-native-window.mjs).

| Native runner | Before exit | After restart |
| --- | --- | --- |
| Windows x64 | AAI, 120 | NEE, 240 |
| macOS 15 Apple silicon | OOI, 120 | ION, 240 |
| macOS 15 Intel | OEI, 120 | NON, 240 |

An [earlier run](https://github.com/NostalgiaRealm/Bookworm-Dutch/actions/runs/50767883404) failed. The Windows runner lacked unzip. On the Mac runners the older internal test missed an Escape pause and timed out on a paused board. The replacement uses 7-Zip on Windows and waits for a focused, visible game with the requested fullscreen state before interacting. The same package bytes passed. These runs verified ordinary input and a saved session. They did not repeat all fixture-based cases from the internal Linux diagnostic or test first-open Gatekeeper prompts.
