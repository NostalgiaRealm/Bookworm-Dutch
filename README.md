# Bookworm Deluxe — Nederlands

Version **2.1.3** runs the original Dutch x86 gameplay as statically recompiled WebAssembly on the web, Windows, Linux and macOS. A JavaScript host handles graphics, sound, input and persistence. The separate [Classic website](https://games.nostalgiarealm.com/bookwormdutch/classic/) uses the earlier JavaScript engine. Both games are in Dutch.

**New in 2.1.3** — When a download ended early or the connection broke, loading could stop or ask you to try again. The game now waits and asks again by itself.

In 2.1.2, music could go silent when switching from the menu to the board in WebKit. Both web editions play music through Web Audio on WebKit. The [playback report](docs/webkit-music.md) compares recorded output before and after the fix.

Testing covered Classic mode through level-up, a natural loss, high scores, retry and restart in both editions, plus shorter Action, tutorial and options checks. Tests used Chromium, Firefox, WebKit, an Android Chrome emulator, offline Linux builds, Wine and native Windows, Intel Mac and Apple silicon runners. See [recompiled results](docs/functional-parity.md), [Classic results](docs/functional-parity-classic.md), [2.1.2 release checks](docs/validation-2.1.2/README.md), [2.1.3 release checks](docs/validation-2.1.3/README.md) and [what is recompiled](docs/recompilation.md). No exhaustive replay of every rank or random sequence was attempted.

The artwork, fonts, dictionary, music and sound effects come from the supplied Dutch installation. The project owner reports written permission to create this port.

## Play

[Play Bookworm Dutch 2.1.3 online](https://games.nostalgiarealm.com/bookwormdutch/) or download it from [GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.1.3) or [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.1.3). All six [release packages](docs/validation-2.1.3/SHA256SUMS) include the recompiled game and original B tile icon. The web ZIP includes both editions. Existing saves work in the new version. Future letter draws can differ from 1.0.1.

- Linux: download the AppImage or extract the Linux archive, then launch it. `./play.sh` also finds local builds in `release/`.
- Windows: extract the Windows ZIP and run `Bookworm Dutch.exe`. Keep the extracted files together.
- On macOS, download the Apple silicon or Intel ZIP and open the extracted app. The builds are ad hoc signed and lack Apple notarization.
- For a website, extract the complete ZIP and follow [the hosting guide](docs/hosting.md).

Desktop builds start fullscreen. F11 changes fullscreen; Escape opens the pause/options screen. The website fills the viewport and requests browser fullscreen on the initial play gesture, subject to browser support. On phones, the board rearranges into a portrait layout with large touch targets. Landscape retains the original 640×480 composition.

Click or tap adjacent tiles, then press **VOER IN**, Enter, or the last selected tile. Dragging back to a letter keeps it and removes the letters after it. Release over a tile to submit a valid dragged word, or outside the tiles to clear it. Right-click clears the selection. Backspace removes the last letter. In portrait mode, **WISSEN** clears it. Click Lex / **SCHUDDEN** to shuffle at the original fire penalty. Settings, profiles, independent Classic/Action saves and high scores stay on the current device and website origin.

The original illustrated tutorial appears for new players and at new games until its “Laat dit scherm niet meer zien” option is selected. It remains accessible through **OPTIES → Hulp**.

### Keeping your progress safe

If a different tab changed the library, the older tab stops saving and offers a copy before reloading. A failed board load offers a backup and waits for confirmation before replacing it. An unreadable library can be downloaded intact before a reset. Reload older 2.0.1 tabs to activate these safeguards. Avoid playing one profile simultaneously in two windows.

### Continuing an older game

The original 1.0.1 site and the recompiled game use the same saves. Open the game in the same browser profile and choose your player and mode. Desktop upgrades also reuse their existing saves.

The [separate JavaScript site](https://games.nostalgiarealm.com/bookwormdutch/classic/) keeps its own progress. On the [live recompiled site](https://games.nostalgiarealm.com/bookwormdutch/), an empty library automatically takes a copy of the Classic site's players, saved boards, scores and settings. If you already play both versions, select your player name, **Bewaren / importeren → Uit Classic importeren**, then check the preview and choose **Importeren**. This adds player copies and preserves your current games. Later progress stays separate. Since 2.0.1 the transfer is included in the downloadable web build. Both sites must use the same browser profile and origin. Use a portable backup for a different site, computer or desktop app.

Choose your player name on the menu, then **Bewaren / importeren** to export or import a portable backup. Imports add new player copies and preserve existing saves. The same screen imports the original `classic.dat` / `action.dat` files and Wine or Windows `.reg` profiles/high scores, and exports `.dat` / `.reg` files for the original game. Files are downloaded separately; the port never writes into the original installation. See [native save compatibility](docs/native-save-format.md) for format details and the original format's unsaved random-state limitations.

## Development and builds

In a 2.1.3 checkout with Node.js 22.12 or later and npm, run the following commands. The generated WebAssembly module is included for development and tests.

```sh
npm ci
node scripts/verify-inputs.mjs
npm test
npm run dev
```

The source includes the game runtime assets in `public/assets/`: graphics, bitmap fonts, Dutch dictionary and text, music, and sound effects. No separate asset extraction, Wine setup, or original installation is needed to run it. Production builds recompile the game first and require Python 3 with Capstone 5.0.7. Install it with `python3 -m pip install -r tools/recomp/requirements.txt` inside a virtual environment. `npm run dist:all` builds the website ZIP, Linux AppImage and tar archive, Windows ZIP and both macOS ZIPs. See [build instructions](docs/builds.md) for individual commands and desktop diagnostics.

The [reviewed research export](original-game-decompiled/README.md) contains aggregate Ghidra inspection pseudocode, disassembly and evidence tables. The captured process image, analysis database, private logs, raw REA data and workstation captures remain local. The packages use only the runtime.

## Implementation and verification

The [WebKit music fix](docs/webkit-music.md) in version 2.1.2 uses Web Audio for music in both editions on WebKit. The report includes recorded output comparisons and instructions for checking track changes, volume and saved games.

Both gameplay modes use the original 52-cell board, 176,221-word Dutch dictionary, Qu behavior, letter frequencies/values, score formula, rewards, bonuses, level thresholds, fire resistance, scramble rules and Action timing traced with REA and Ghidra. The translated gameplay functions execute on every playthrough. The high-score screen uses the original artwork and four tables. Original selection and feeding sounds are wired to their recovered native events. The renderer uses recovered Lex sequences and tile animation behavior.

See [native save verification](docs/native-reader-210.md), [rule evidence](docs/rules-evidence.md), [animation evidence](docs/animation-evidence.md) and [known differences](docs/parity.md). All four high-score tables are local. The defunct online score service is intentionally excluded.

The original game's artwork, sound, music and trademarks retain their respective ownership. No general redistribution license is granted by this repository; distribution must stay within the owner's permission.
