# Bookworm Dutch 2.1.2 desktop checks

The desktop packages contain the recompiled edition and use Electron 44.9.2. The [WebKit music report](../webkit-music.md) covers the playback fix on both websites.

## Offline Linux and Wine checks

On 21 December 2026 the [desktop launch test](../../scripts/check-desktop-launch.py) ran the Linux tar archive and AppImage once each, then the Windows ZIP three times. Each run used a separate profile, a private 1100 × 850 Xvfb screen, a private audio monitor and a network namespace with only loopback. Each Windows run created a fresh 64-bit Wine 11.23 prefix and launched `Bookworm Dutch.exe` without command-line switches. The AppImage used `--appimage-extract-and-run`. FUSE mounting was outside this check.

The test waited for two title-screen matches before sending mouse and keyboard input. It created a player, entered Classic mode, checked the tutorial and board artwork, selected and deselected the first tile, saved and exited. On restart it resumed the game, compared the player name and tiles against the earlier screenshots, selected a tile again and exited.

| Package | Fresh audio RMS | Restart audio RMS | Restored player and board |
|---|---:|---:|---|
| Linux x64 tar.gz | 2208.8 | 1562.1 | Exact match |
| Linux x86-64 AppImage | 2218.2 | 1562.6 | Exact match |
| Windows x64 ZIP under Wine, run 1 | 1944.9 | 1312.6 | Exact match |
| Windows x64 ZIP under Wine, run 2 | 2006.5 | 1323.0 | Exact match |
| Windows x64 ZIP under Wine, run 3 | 1891.9 | 1293.4 | Exact match |

The [offline results](offline.json) include the archive hashes, title matches, image differences and exit codes. The audio measurements are root mean square amplitudes across each launch, in signed 16-bit sample units. They confirm signal on the private monitor. Identifying individual tracks or effects requires a separate recording comparison.

All ten launches accepted tile selection, produced audio and exited with status zero. On all five restarts the compared player-name and tile regions matched pixel for pixel. Wine logged network lookup and socket failures in isolation, DRI3 warnings, COM errors and unavailable pen input. No GPU process failure appeared in the logs.

## Native Windows and macOS checks

The [native workflow](https://github.com/NostalgiaRealm/Bookworm-Dutch/actions/runs/50812464009) downloaded each ZIP from GitLab, checked its SHA-256 and ran `codesign --verify --deep --strict` on both Mac apps. The Mac apps use ad hoc signatures and have no Developer ID or notarization.

The [input driver](../../scripts/check-native-window.mjs) checked fullscreen at launch, toggled it with F11, opened Classic mode, saw the tutorial, submitted a word and paused with Escape. On restart it checked the saved board and submitted a second word. The [native sessions](native-desktop.json) show the cumulative scores. Native runs checked gameplay and persistence without recording audio.

| Native runner | First word and score | Word and score after restart |
|---|---|---|
| Windows x64 | OEI, 120 | AAN, 240 |
| macOS 15 Apple silicon | NEE, 120 | OEI, 240 |
| macOS 15 Intel | OEI, 120 | ODE, 270 |

## Reproducing the checks

The [archive checks](archives.json) cover 130 passing unit tests, 382 bundled files, the identical Electron application archive across all five desktop packages, the platform binaries and the web ZIP. All tested package hashes matched the [2.1.2 checksums](SHA256SUMS).

Follow the [build and test prerequisites](../builds.md), put Wine 11.23 on `PATH` and place the release files in `release/`. From the project root, run each command separately.

```sh
python3 scripts/check-desktop-launch.py tar --version 2.1.2
python3 scripts/check-desktop-launch.py appimage --version 2.1.2
python3 scripts/check-desktop-launch.py wine --version 2.1.2
python3 scripts/check-desktop-launch.py wine --version 2.1.2
python3 scripts/check-desktop-launch.py wine --version 2.1.2
```
