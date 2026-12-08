# Bookworm Deluxe — Nederlands

A local JavaScript/Canvas port of the supplied Dutch Bookworm Deluxe installation. It runs as a static website and as a bundled Windows or Linux desktop game. Original graphics, bitmap fonts, Dutch vocabulary, music and sound effects are imported from the installation specified by the project owner, who states they have written permission to create this port.

## Play

Download versioned desktop and website packages from [GitHub Releases](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases) or [GitLab Releases](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases). The 1.0.1 packages predate the B tile icon and the mouse and touch selection fixes; run or build the source below for those updates.

- Linux: download the AppImage or extract the Linux archive, then launch it. `./play.sh` also finds local builds in `release/`.
- Windows: extract the Windows ZIP and run `Bookworm Dutch.exe`. Keep the extracted files together.
- Website: extract the web ZIP onto an HTTP(S) static host. No backend is required. Do not launch the website by double-clicking `index.html`.

Desktop builds start fullscreen. F11 changes fullscreen; Escape opens the pause/options screen. The website fills the viewport and requests browser fullscreen on the initial play gesture, subject to browser support. On phones, the board rearranges into a portrait layout with large touch targets. Landscape retains the original 640×480 composition.

Click or tap adjacent tiles, then press **VOER IN**, Enter, or the last selected tile. In the current source, dragging back to a letter keeps it and removes the letters after it. Release over a tile to submit a valid dragged word, or outside the tiles to clear it. Right-click clears the selection. Backspace removes the last letter. In portrait mode, **WISSEN** clears it. Click Lex / **SCHUDDEN** to shuffle at the original fire penalty. Settings, profiles, independent Classic/Action saves and high scores stay on the current device and website origin.

The original illustrated tutorial appears for new players and at new games until its “Laat dit scherm niet meer zien” option is selected. It remains accessible through **OPTIES → Hulp**.

Choose your player name on the menu, then **Bewaren / importeren** to export or import a portable backup. Imports add new player copies and preserve existing saves. The same screen imports the original `classic.dat` / `action.dat` files and Wine or Windows `.reg` profiles/high scores, and exports `.dat` / `.reg` files for the original game. Files are downloaded separately; the port never writes into the original installation. See [native save compatibility](docs/native-save-format.md) for format details and the original format's unsaved random-state limitations.

## Development and builds

The source is hosted on [GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch) and [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch). Clone either repository or extract its source archive, then run these commands from the project folder. Use Node.js 22.12 or later and npm.

```sh
npm ci
npm test
npm run dev
```

The source includes the game runtime assets in `public/assets/`: graphics, bitmap fonts, Dutch dictionary and text, music, and sound effects. No separate asset extraction, Wine setup, or original installation is needed to run it. `npm run dist:all` builds the website ZIP, Linux AppImage and tar archive, and Windows ZIP. See [build instructions](docs/builds.md) for individual commands and desktop diagnostics.

Private raw REA snapshots, the reconstructed native DLL, and workstation captures remain local and are excluded from the public source and game packages. The public technical notes describe the recovered behavior; these private research files are not build or runtime dependencies.

## Implementation and verification

Both gameplay modes use the original 52-cell board, 176,221-word Dutch dictionary, Qu behavior, letter frequencies/values, score formula, rewards, bonuses, level thresholds, fire resistance, scramble rules and Action timing reconstructed from the installed game with REA. The high-score screen uses the original artwork and four tables. Original selection and feeding sounds are wired to their recovered native events. The renderer uses recovered Lex sequences and tile animation behavior.

Engine, animation and persistence tests cover numerical rules, timing, save/resume and byte-for-byte native save round trips. Runtime diagnostics exercise valid words, original media, reload persistence, fullscreen, tutorial, scores, mobile controls, backups and summary screens. Public notes and selected validation reports are in `docs/`; screenshots and workstation-specific reports remain local. Native Linux, Android Chrome in an emulator, WebKitGTK and the Windows executable under Wine are exercised. A native Windows machine and physical iOS device are not available; see [Windows validation](docs/windows-validation.md).

The defunct online score service is deliberately excluded at the owner's request. All four high-score tables work locally. Remaining verification boundaries are documented in [parity notes](docs/parity.md), [rules evidence](docs/rules-evidence.md), and [UI/sound evidence](docs/ui-parity.md). The port is substantially reconstructed from native code, but it is not claimed to be a verified 100% equivalent replacement: every rare animation and native random sequence has not been replayed in lockstep with the original.

The original game's artwork, sound, music and trademarks retain their respective ownership. No general redistribution license is granted by this repository; distribution must stay within the owner's permission.
