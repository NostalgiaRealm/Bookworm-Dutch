# Verification records

The [2.1.3 release checks](validation-2.1.3/README.md) cover downloads that end early and the packages of that version.

The [2.1.2 release checks](validation-2.1.2/README.md) cover both websites, upgrades, packages and platform tests. The [2.1.2 publication report](validation-2.1.2/publication.md) records independent builds and all 14 public downloads. The [WebKit music report](webkit-music.md) covers the 2.1.2 playback fix, recordings and regression checks in both editions.

The [2.1.1 release checks](validation-2.1.1/README.md) cover the restored button sound, both web editions, desktop packages and updates from 2.1.0. The [publication report](validation-2.1.1/publication.md) records all 14 public download checks and independent builds from both tagged repositories.

The [2.1.0 verification report](validation-2.1.0/README.md) covers gameplay, save safety, browser upgrades, Android and desktop tests. The [publication report](validation-2.1.0/publication.md) records independent builds from both public repositories, release download checks and the website deployment.

Earlier reports cover [2.0.1 save transfer and packaging](validation-2.0.1/README.md) and [the first recompiled release, 2.0.0](recompilation.md#verification-on-december-13-2026). The following record and [1.0.1 checksums](validation-1.0.1/SHA256SUMS) cover the earlier JavaScript release.

## 14 October 2026

## Rules, native files and persistence

The 1.0.1 release suite covers Dutch word lookup and scores, native MT19937 behavior and refill order, bonus selection, rewards, fire resistance and Action timing, pause behavior, level transitions, and deterministic save round trips. It also checks profile/high-score persistence, phone coordinate mappings, native book/animation timing, and portable backups. The release passed 58 unit tests. The build report is retained locally as `docs/build-verification.json`; the public [test output](unit-test-output.tap) records the release unit run.

Later that day, the source suite passed 72 tests after the pointer selection fixes. The separate Chromium run checked 47 mouse and touch assertions against the Vite development server. The packaged builds predate these changes. [Pointer report](pointer-validation.json)

Native-file tests import the original version-3 fixture, preserve an untouched file byte for byte, export fresh Classic and Action saves, update variable-length strings and counters, and reject malformed files. Registry tests cover Wine text and Windows UTF-16 exports, including all four original score tables. Import merges create separate player copies.

## Desktop application checks

The repeatable Electron diagnostic uses temporary save and download directories. It creates a player, checks the automatic tutorial and opt-out preference, submits real dictionary words, and reloads the same board/score/game identity. It decodes original graphics/music/effects, verifies F11 and Escape, checks all four score tables, and rotates between 390×844 and 844×390 without changing the game.

The Action test confirms that its clock continues during feeding and observes the first automatic fire after the native 10,000 ms cycle plus 3,350 ms ignition delay. Observation occurs slightly after that boundary because the diagnostic samples the state.

The extended check confirms that the clock and rendered board pixels remain unchanged while ordinary Options are open. It downloads and imports a portable backup through the real UI, imports the original `.dat` fixture and exports identical bytes, and downloads/imports a native `.reg` file. A completed native save is rejected with a Dutch explanation and leaves the existing library unchanged. It then loads controlled save fixtures, submits KAS through the letter controls, and observes the actual level-up and bottom-fire game-over book screens. The footer is clicked only after the native animation enables it, and game over continues to High Scores.

Local reports identify the executable and runtime. These records and their screenshots are excluded from the public source because they retain workstation paths; the diagnostic scripts can generate fresh reports:

- `desktop-smoke-linux.json`: development Electron runtime.
- `desktop-smoke-linux-packaged.json`: distributed Linux executable.
- `desktop-smoke-linux-appimage.json`: distributed AppImage.
- `desktop-smoke-windows-wine11.15.json`: Windows executable in an isolated Wine 11.15 prefix using the explicit compatibility switches.

The local `options-smoke-*`, `levelup-smoke-*` and `gameover-smoke-*` screenshots accompany the extended reports. Native Windows execution remains unverified; Wine-compatible execution is reported separately. See [Windows validation](windows-validation.md) for the investigated runtime issue and workaround.

## Android and WebKit

Android 16 / API 36 with Chrome 153 passed real touch-drag selection, gameplay, audio decoding, rotation, and save/resume in the installed read-only emulator. Native Android input opens Gboard, keeps the player-name field above the keyboard, and submits a new profile with Enter. Options and backup buttons remain at least 44 CSS pixels high. `android-validation.json` records the measured viewport and hit-target sizes. WebKitGTK 2.54.1 passed independently with an ephemeral profile and real input for its audio gesture requirement; see `webkit-validation.json`.

These are actual Android-browser and WebKit-engine checks. Physical Android hardware and iOS Safari were not available. `platform-validation.md` records the inventory boundary, commands and screenshots.

## Release integrity and remaining evidence boundaries

The local `docs/build-verification.json` records the four version 1.0.1 archives, sizes, hashes, archive-content checks, bundled-source consistency, test count and platform report statuses. These packages predate the later icon and selection fixes. Download versioned packages from [GitHub Releases](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases) or [GitLab Releases](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases); source includes the updated game code and runtime assets.

With the four matching archives and checksum manifest in `release/`, run `(cd release && sha256sum --check SHA256SUMS)` from the project root. Each local release runtime report identifies the tested production JavaScript bundle and test time. `node scripts/verify-release.mjs` repeats the archive/source checks and unit suite after fresh builds and platform diagnostics. Earlier version 1.0.0 archives and machine-specific reports remain local; their retained checksum manifest and explanatory note are under `docs/validation-1.0.0/`.

Public source contains technical notes, text disassembly/decompilation records, the native save test fixture, and selected portable validation reports. Raw REA snapshots, the reconstructed native DLL, screenshots and workstation-specific reports remain local. They are research evidence, not build dependencies.

No original DLL is loaded by the port. The original defunct online-score/update/registration services are intentionally excluded. Browser fullscreen and audio still obey their platform's gesture policies; the backup UI transfers data between independent browser or desktop stores. Consult `parity.md` and the native evidence ledgers for the exact scope of reconstructed behavior rather than treating a passing test suite as an exhaustive synchronized playthrough.
