# WebKit music playback in 2.1.2

Version 2.1.2 fixes a music dropout in the recompiled and Classic JavaScript editions. These checks used local production exports on 21 December 2026. The 2.1.1 build provided the baseline. All 753 files in the 2.1.2 web ZIP matched the tested export byte for byte.

## Reproduction

In a fresh WebKit session, start the game, create a player and select Classic mode while the menu music is playing. Listen past the first few seconds of the board. The original game starts the board music at the beginning. On the [2.1.1 WebKit runner](validation-2.1.1/browser.md#audio-observation), the media position could jump tens of seconds ahead while the output went silent.

A plain page changing from one audio blob to another reproduced the problem without the game. With a 575 ms delay between starting the menu and changing to the board, one of five fresh Ogg trials and one of five MP3 trials raised a media error and produced no final signal. Some MP3 trials also reported an incorrect duration. Four control trials decoding the same Ogg tracks through Web Audio produced the expected 200.08-second board track and nonzero output. This isolates a failure in the media playback path. The exact underlying engine defect is unknown.

## Fix

Both editions use [the same audio manager](../src/audio.js). On WebKit, music now uses the existing unlocked AudioContext, a dedicated gain for music and a buffer source for the active song. The menu intro hands over to its loop, board and danger tracks repeat, and game-over tracks play once. Pause freezes the context clock. Music and effects retain separate volume controls. Regular desktop Chromium, Android Chrome, Firefox and Electron continue to use media elements for music. Playwright’s headless Chromium reports `HeadlessChrome/` in its user agent and also uses the Web Audio path in this build.

The download queue still validates the original files. A failed Ogg decode can use the shipped MP3. Switching tracks stops and disconnects the previous song. Each request checks that it is still current after downloads and decodes, so stale callbacks cannot start the wrong track. Decoding runs serially. The effects cache never holds decoded songs. At 44.1 kHz the longest stereo buffer occupies about 67 MiB. Decoding can add startup delay, and peak process memory can be higher.

## Recorded playback

These [measurements](webkit-music.json) used Playwright 1.58.2 with WPE WebKit 26.0 on Linux. We alternated editions for ten fresh profiles per build, selecting Classic mode through the UI. Each run recorded a private audio output monitor at 48 kHz, mono, signed 16-bit. No external speakers or microphone were involved.

| Edition | Silent final seconds in 2.1.1 | Silent final seconds after fix | Fixed recordings matching the opening music |
| --- | ---: | ---: | ---: |
| Recompiled | 5 of 5 | 0 of 5 | 5 of 5 |
| Classic JavaScript | 2 of 5 | 0 of 5 | 5 of 5 |

Six failed runs reported media positions near 80 or 193 seconds after only a few seconds. One silent run supplied no usable final playback event. We compared a one-second window ending 50 ms before the recording stopped with the opening ten seconds of [classic.ogg](../public/assets/music/classic.ogg), using normalized cross-correlation at 8 kHz. All ten fixed recordings matched between 2.77 and 3.45 seconds into the track, with correlations from 0.9599 to 1.0000. These samples establish audible output in the virtual device and the identity of the song. They do not measure performance or establish an overall failure rate.

## Play and recovery

All 130 automated tests passed. Recompiled and Classic builds each passed the local 429/503 recovery checks with a real move and save. Of the 753 files in the local web ZIP, 749 matched the published ZIP byte for byte. Only the two scripts and their HTML entries changed. Both build directories matched the tested export.

| Browser | Recompiled | Classic JavaScript |
| --- | --- | --- |
| WPE WebKit | Classic and Action, settings and relaunch passed | Same checks passed |
| Firefox | Both modes, settings and relaunch passed | Same checks passed |
| Chromium | Mouse, two level-ups and game over at 8,290 | Rotated touch input, two level-ups and game over at 8,230 |

The Chromium runs included high-score entry, retry, Action mode and a saved restart. The dedicated WebKit signal test checked the music independently of effects. It confirmed a single song after transitions, no signal when muted and the same playback position advancing again after unmuting. After changing to Action and reopening the Classic board, both editions continued from 120 to 270 points on the first successful run.

The longer test let the full 87.06-second menu intro finish in each edition. Each handed over to the 71.70-second repeat track with one active music source. Each then played Classic, returned to the menu, played Action, restored the Classic board and increased the score from 120 to 240. The test checked the start and loop setting of the repeat track. It did not wait for a complete second loop.

An initial test counted stopped and disconnected sources as active while waiting for an end event. The probe now observes both explicit stops and natural endings. The separate output recordings above were captured without this probe.

## Regression checks

The [focused WebKit test](../scripts/check-webkit-music.mjs) measures samples after the music volume control. It checks the Classic, menu and Action tracks, mutes and restores music without starting a second source, then reloads the board and scores again. The [unit tests](../tests/music.test.js) cover fast track changes, stale callbacks, pause and resume, format fallback and one-shot tracks. The [gameplay test](../scripts/play-route.mjs) now meters effects and decoded music separately.

From a source checkout with the [build requirements](builds.md) and Playwright WebKit installed, pass an extracted combined web build to the test. The optional `--intro` waits for the full menu introduction to end in each edition.

```sh
npm test
node scripts/check-webkit-music.mjs path/to/extracted-web-build
node scripts/check-webkit-music.mjs path/to/extracted-web-build --intro
node scripts/check-webkit-music.mjs --live
```

The directory commands use a local HTTPS origin. The last command checks the two public game URLs. Each test uses temporary profiles. Set `BOOKWORM_WEBKIT` to an alternate Playwright WebKit executable if needed. These runs did not use physical Apple devices or Safari on macOS.
