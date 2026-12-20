# Bookworm Deluxe — Nederlands

Tested (2.0.1): 101 automated tests; Classic and Action games resumed and continued after the upgrade from 1.0.1 and the Classic site import, in Chromium, the Linux packages and the Windows build under Wine 11.15. Android emulator Chrome and WebKitGTK passed earlier UI checks. Not tested: Firefox, a real phone, Safari/iOS, native Windows, a synchronized replay against the original. See [the limits of those checks](docs/parity.md).

Version 2.0.1 runs the Dutch game's original x86 gameplay code as statically recompiled WebAssembly on websites, Windows and Linux. A JavaScript host handles the canvas, mobile layout, audio, profiles and platform integration. See [what is recompiled](docs/recompilation.md) and [the verification boundaries](docs/parity.md).

The artwork, fonts, dictionary, music and sound effects come from the supplied Dutch installation. The project owner reports written permission to create this port.

## Play

[Play Bookworm Dutch 2.0.1 online](https://games.nostalgiarealm.com/bookwormdutch/) or download it from [GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.0.1) or [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.0.1). All four [release packages](docs/validation-2.0.1/SHA256SUMS) include the recompiled gameplay, original B tile icon and updated mouse and touch controls. Existing saves work in the new version. Future letter draws can differ from 1.0.1.

- Linux: download the AppImage or extract the Linux archive, then launch it. `./play.sh` also finds local builds in `release/`.
- Windows: extract the Windows ZIP and run `Bookworm Dutch.exe`. Keep the extracted files together.
- Website: extract the web ZIP onto an HTTP(S) static host. No backend is required. Do not launch the website by double-clicking `index.html`.

Desktop builds start fullscreen. F11 changes fullscreen; Escape opens the pause/options screen. The website fills the viewport and requests browser fullscreen on the initial play gesture, subject to browser support. On phones, the board rearranges into a portrait layout with large touch targets. Landscape retains the original 640×480 composition.

Click or tap adjacent tiles, then press **VOER IN**, Enter, or the last selected tile. In the current source, dragging back to a letter keeps it and removes the letters after it. Release over a tile to submit a valid dragged word, or outside the tiles to clear it. Right-click clears the selection. Backspace removes the last letter. In portrait mode, **WISSEN** clears it. Click Lex / **SCHUDDEN** to shuffle at the original fire penalty. Settings, profiles, independent Classic/Action saves and high scores stay on the current device and website origin.

The original illustrated tutorial appears for new players and at new games until its “Laat dit scherm niet meer zien” option is selected. It remains accessible through **OPTIES → Hulp**.

### Continuing an older game

The original 1.0.1 site and the recompiled game use the same saves. Open the game in the same browser profile and choose your player and mode. Desktop upgrades also reuse their existing saves.

The [separate JavaScript site](https://games.nostalgiarealm.com/bookwormdutch/classic/) keeps its own progress. On the [live recompiled site](https://games.nostalgiarealm.com/bookwormdutch/), an empty library automatically takes a copy of the Classic site's players, saved boards, scores and settings. If you already play both versions, select your player name, **Bewaren / importeren → Uit Classic importeren**, then check the preview and choose **Importeren**. This adds player copies and preserves your current games. Later progress stays separate. Version 2.0.1 includes this transfer in the downloadable web build. Both sites must use the same browser profile and origin. Use a portable backup for a different site, computer or desktop app.

Choose your player name on the menu, then **Bewaren / importeren** to export or import a portable backup. Imports add new player copies and preserve existing saves. The same screen imports the original `classic.dat` / `action.dat` files and Wine or Windows `.reg` profiles/high scores, and exports `.dat` / `.reg` files for the original game. Files are downloaded separately; the port never writes into the original installation. See [native save compatibility](docs/native-save-format.md) for format details and the original format's unsaved random-state limitations.

## Development and builds

In a 2.0.1 checkout with Node.js 22.12 or later and npm, run the following commands. The generated WebAssembly module is included for development and tests.

```sh
npm ci
npm test
npm run dev
```

The source includes the game runtime assets in `public/assets/`: graphics, bitmap fonts, Dutch dictionary and text, music, and sound effects. No separate asset extraction, Wine setup, or original installation is needed to run it. Production builds recompile the game first and require Python 3 with Capstone 5.0.7. Install it with `python3 -m pip install -r tools/recomp/requirements.txt` inside a virtual environment. `npm run dist:all` builds the website ZIP, Linux AppImage and tar archive, and Windows ZIP. See [build instructions](docs/builds.md) for individual commands and desktop diagnostics.

Private raw REA snapshots, the reconstructed native DLL, and workstation captures remain local and are excluded from the public source and game packages. The public technical notes describe the recovered behavior; these private research files are not build or runtime dependencies.

## Implementation and verification

Both gameplay modes use the original 52-cell board, 176,221-word Dutch dictionary, Qu behavior, letter frequencies/values, score formula, rewards, bonuses, level thresholds, fire resistance, scramble rules and Action timing traced with REA and Ghidra. The translated gameplay functions execute on every playthrough. The high-score screen uses the original artwork and four tables. Original selection and feeding sounds are wired to their recovered native events. The renderer uses recovered Lex sequences and tile animation behavior.

Engine, animation and persistence tests cover numerical rules, timing, save/resume and byte-for-byte native save round trips. Runtime diagnostics exercise valid words, original media, reload persistence, fullscreen, tutorial, scores, mobile controls, backups and summary screens. Public notes and selected validation reports are in `docs/`; screenshots and workstation-specific reports remain local. Earlier releases were also tested under Wine. See [version 2 checks](docs/recompilation.md) for the current scope. A native Windows machine and physical iOS device are not available; see [Windows validation](docs/windows-validation.md).

The defunct online score service is deliberately excluded at the owner's request. All four high-score tables work locally. Remaining verification boundaries are documented in [parity notes](docs/parity.md), [rules evidence](docs/rules-evidence.md), and [UI/sound evidence](docs/ui-parity.md). The port is substantially reconstructed from native code, but it is not claimed to be a verified 100% equivalent replacement: every rare animation and native random sequence has not been replayed in lockstep with the original.

The original game's artwork, sound, music and trademarks retain their respective ownership. No general redistribution license is granted by this repository; distribution must stay within the owner's permission.
