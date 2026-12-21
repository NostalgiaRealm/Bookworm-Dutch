# Bookworm Dutch 2.1.1 desktop checks

The 2.1.1 Linux tar package restored the **VOER IN** press sound. Both the fresh game and the resumed game played the click while the mouse button was held. Releasing it played the word-completion sound and advanced the score. The same test on 2.1.0 produced silence until release.

## Submit sound comparison

The test used the extracted [2.1.0](../validation-2.1.0/SHA256SUMS) and [2.1.1](SHA256SUMS) Linux x64 tar packages on 21 December 2026. Each version had its own temporary profile. Playwright selected a valid word one letter at a time, pressed the submit button, held it for one second and released it. Each version saved the game and exited. After a restart, the test checked the board, score and settings and submitted another word.

| Version | Session | Word | Score before / held / released | Press click | Completion sound |
|---|---|---|---|---|---|
| 2.1.0 | Fresh | WEB | 0 / 0 / 300 | Absent | Present |
| 2.1.0 | Restart | KEF | 300 / 300 / 570 | Absent | Present |
| 2.1.1 | Fresh | HUK | 0 / 0 / 360 | Present | Present |
| 2.1.1 | Restart | UUR | 360 / 360 / 690 | Present | Present |

To repeat the comparison, set music to zero and effects to 100% in the options. Use Classic mode and click each tile separately to leave the word selected. Move to **VOER IN** and wait for the letter sounds to finish before pressing. Do not drag the word, since that gesture can submit it on release.

The private output monitor recorded mono 48 kHz signed 16-bit PCM. The test compared each recording against the first 185 ms of the decoded [button click](../../public/assets/sounds/buttonclick.ogg) and [completion cue](../../public/assets/sounds/wordcomplete.ogg). It used normalized cross-correlation with a threshold of 0.5 and a search window from 60 ms before to 400 ms after the relevant input for the strongest match. Input offsets came from the monitor's delivered sample count, so timing includes buffering.

- **2.1.0** had all-zero samples during both holds. The strongest correlation with the click anywhere in either recording was 0.199, below threshold.
- **2.1.1** matched the click at 1.0000 to four decimal places, approximately 45 and 63 ms after pointer down. Both versions matched the completion cue at 0.9989 after release.

The [offline measurements](offline.json) contain the sample offsets, signal levels and scores under `submitComparison`. This waveform comparison covers the Linux tar package. The following checks sampled overall audio activity separately.

## Offline first launch and restart

The [desktop launch test](../../scripts/check-desktop-launch.py) started each package in a private 1100 × 850 Xvfb desktop with only a loopback interface. It sampled the actual desktop before launch and throughout startup. It required two title matches before sending input. Times below are the first matching samples after launch, in fresh / returning order.

| Package | First title in seconds | Audio RMS | Restored player and board |
|---|---:|---:|---|
| Linux x64 tar.gz | 0.5 / 0.5 | 2259.6 / 1616.9 | Match |
| Linux x86-64 AppImage, extraction mode | 1.0 / 1.0 | 2228.7 / 1608.8 | Match |
| Windows x64 ZIP, Wine 11.23 run 1 | 1.5 / 1.5 | 2154.0 / 1444.8 | Match |
| Windows x64 ZIP, Wine 11.23 run 2 | 1.5 / 1.5 | 2165.2 / 1451.1 | Match |
| Windows x64 ZIP, Wine 11.23 run 3 | 1.5 / 2.0 | 2169.6 / 1350.3 | Match |

Each pair used a new profile and, on Wine, a new 64-bit prefix. The Windows executable received no compatibility or diagnostic switches. All ten launches reached the Dutch title, accepted input, produced audio and exited with status zero. Fresh sessions created a player, entered Classic mode, showed the tutorial, selected a tile, saved and exited. All five restarts restored pixel-identical player-name and board regions, then accepted tile selection again.

Audio RMS gives the root mean square amplitude in signed 16-bit sample units for a whole launch. Wine logged socket and lookup failures on the isolated network, DRI3 warnings and COM and pen-device messages. No GPU process failure appeared in the logs. The AppImage used `--appimage-extract-and-run`. This run did not exercise FUSE.

## Native Windows and macOS results

The [native workflow](https://github.com/NostalgiaRealm/Bookworm-Dutch/actions/runs/50801580692) downloaded each release ZIP from GitLab, checked its SHA-256 and verified both Mac signatures with `codesign --verify --deep --strict`. Each [packaged game](native-desktop.json) started fullscreen, toggled fullscreen with F11, showed the tutorial, accepted a word and paused with Escape. On relaunch the [input driver](../../scripts/check-native-window.mjs) confirmed the saved board and scored another word.

| Native runner | Before exit | After restart |
|---|---|---|
| Windows x64 | OER, 150 | IER, 300 |
| macOS 15 Apple silicon | OEI, 120 | NEE, 240 |
| macOS 15 Intel | AAN, 120 | OEI, 240 |

These runs checked gameplay and persistence. The direct audio recording above was a separate Linux test. The Mac packages use ad-hoc signing and have no Developer ID or notarization.

## Archive checks and reproduction

All tested hashes matched the [release manifest](SHA256SUMS). The [archive report](archives.json) covers the common desktop ASAR, the two Mac architectures and their ad-hoc signatures, Linux and Windows contents, the combined web ZIP and 120 passing unit tests.

Use the [build and test prerequisites](../builds.md), put Wine 11.23 on PATH and run the commands below individually. The three Wine invocations provide independent fresh starts and restarts.

```sh
python3 scripts/check-desktop-launch.py tar
python3 scripts/check-desktop-launch.py appimage
python3 scripts/check-desktop-launch.py wine
python3 scripts/check-desktop-launch.py wine
python3 scripts/check-desktop-launch.py wine
```
