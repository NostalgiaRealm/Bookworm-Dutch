# Dutch Bookworm 2.1.2 verification and differences

The [recompilation guide](recompilation.md) identifies which gameplay routines run in WebAssembly and which functions the browser handles. The [playthrough report](functional-parity.md) covers real inputs, save recovery, website upgrades and platform checks. The archived [Classic site](functional-parity-classic.md) runs its own JavaScript game. Both editions share the Canvas renderer.

In 2.1.2, both sites use Web Audio for music on WebKit. See the [music tests](webkit-music.md) and [package and website checks](validation-2.1.2/README.md).

In 2.1.1 both editions restore the original click on a valid **Voer in** press. The [sound traces](validation-2.1.1/sound.json) compare 2.1.0, the new ZIP and the live sites. See the [2.1.1 checks](validation-2.1.1/README.md) for gameplay, upgrades and packages.

This port targets the activated Dutch edition supplied by the owner. The owner explicitly excluded the defunct online score service. Registration/trial restrictions and obsolete update services are outside this activated-game port. The testing scope covers representative play through game over and shorter checks of the other modes and platforms.

| Area | Behavior and evidence |
| --- | --- |
| Dutch content | Original full dictionary, bonus list, localization, letter values/frequencies and Qu expansion. This edition has no definitions database. |
| Rules | Both modes, 52-cell hex adjacency, scoring, bonus escalation, reward combinations, level/rank tables, resistance, fire/countdown, shuffle safeguards, game over. Later REA corrections cover native refill draw order, fire-letter rerolls, deferred first bonus word and longest-word ties. |
| Profiles and saves | Local players, independent mode saves, tutorial/hint preferences and all four score tables. Existing 1.x saves carry over on the same origin. The website can also copy saves from the separate JavaScript Classic site, automatically for an empty library or by explicit import for existing players. Portable JSON backups move progress between website origins and desktop installations. Imports add player copies. A stale window stops saving when it detects newer data. Unreadable data stays available to download until the player explicitly resets it. |
| Original save compatibility | Original v3 DAT import/export, lossless unchanged file round trip, new exports, Wine/Windows registry profile/preferences/high-score import/export. See the [format](native-save-format.md) and [native reader test](native-reader-210.md). |
| Screens | Original title/menu/board/tutorial/high-score art and bitmap fonts. Options use original panel/button/slider/checkbox artwork. Level/game-over books use original fonts, ranks, banners and continue footer, with native falling/bounce/reveal timing. |
| Audio | [2.1.2 WebKit music fix and recordings](webkit-music.md). Original selection and bonus-word sound mapping, notes/chomps/falls/flames, reward voices, module music and danger/game-over tracks. Ogg plus MP3 compatibility fallback. The visual clock controls queued gameplay cues. Menu sounds can play while the board is paused. |
| Animation | Recovered Lex sequences/springs/arbitration, feeding/drop physics, native fire-sheet crops and overlay periods, gem glow, scramble/superbonus spin, bonus-panel slides/arrows/glow, burn delays/particles, floating-text fade and staged game-over flash. See [animation evidence](animation-evidence.md). |
| Mobile | Tap/drag selection, portrait board/tutorial/summary controls, landscape original composition, state-preserving rotation and safe-area handling. The [earlier platform checks](platform-validation.md) cover Android emulator Chrome, WebKitGTK and Electron. The 2.1.0 report identifies which runs used simulated touch. |
| Selection | Translated native pointer handlers for inclusive backtracking, click branch repair, deferred tail-click submission, final release hit testing, outside-release clearing, and original invalid-selection sound behavior. See [input evidence](selection-evidence.md). |
| Desktop/web | [2.1.0 desktop checks](validation-2.1.0/desktop.md) cover packaged Linux and Windows under Wine 11.23. The [2.0.1 checks](validation-2.0.1/README.md) separately record the website, Linux builds, Wine 11.15 with compatibility switches and the ZIP and tar content comparisons. |

## Animation and sound

The [native animation audit](animation-evidence.md) recovered the 10 ms update interval, all 36 Lex frame sequences, tile motion and the sound schedule from the supplied image. The 2.1.0 [renderer](../src/renderer.js) loads packed graphics and decodes up to six images at a time. This change leaves the motion formulas intact.

The ten [animation tests](../tests/animation.test.js) and two [book tests](../tests/book-motion.test.js) passed in the 2.1.0 source run. They check Lex's spring at 60 and 144 Hz, a frozen feeding chain, chomp scheduling, falling and particle motion, 60 and 80 ms fire cycles, a 770 ms burn delay, the one-second shuffle spin and bonus labels. The game-over checks place the flash and 700 particles at 600 ms after readiness and the transition end at 1,600 ms. The book checks cover falling, bounce, the banner reveal and time formatting. The browser playthrough also reached the result book and the score screen.

### Differences and limits

- **Pointer score label, corrected in the recompiled edition.** The 2.0.1 browser host calculated (260, 182) from the artwork for a word ending on tile 2. The [translated handler](../tests/native-input.test.js) supplies (261, 182). The 2.1.0 [browser handler](../src/main.js) now uses the native coordinates directly, moving the unclamped label one logical pixel to the right without changing the word or points. The [selection regression](../tests/selection.test.js) selects tiles 0, 1 and 2, then releases over tile 51 to check that the label follows the last selected letter. The archived JavaScript edition retains its separate pointer handling.
- **Visual timing.** The game host resolves gaps in burning columns while the presentation waits to display the fall. The browser advances its clock by at most 250 ms per frame. A long stall can delay motion and group queued sounds on the next frame. Warning bubble placement, speech during overlapping effects and timing after a delayed audio download have no synchronized comparison against the native game.
- **Rendering.** Both websites use Canvas compositing and font blending. Particle paths, idle expressions and some reward voices use JavaScript randomness. Exact effects and pixel output can differ. Portrait mode crops and rearranges the original landscape artwork and replaces the sliding bonus panel with a single-line bonus word.
- **Instructions.** The [hint audit](animation-evidence.md#final-bonus-word-and-hint-audit) found no automatic trigger for entries 5 to 8. The port supports the associated controls and omits speculative popups.

## Original saves and platforms

- The [Dutch x86 reader](native-reader-210.md) consumed the fixture, both edited 20,702-byte exports and all eight 20,676-byte browser downloads through the footer. The check verified the restored tiles, selected word, statistics, level, timers and scores in native memory.
- The [Dutch Zylom 1.30 trial on Windows XP](validation-2.1.0/original-game.md) opened both edited saves through **Verder**, resumed after a restart and wrote saves that both live sites could continue. The time-limited trial matched 391 resource hashes from the original activated installation. Its launcher and DLL hashes differed, so the menu check applies to the trial.
- Original saves omit the shared RNG cursor, previous-letter cache and refill-level cache. They preserve whole seconds of play time. The port can restore a board without being able to predict the exact later draws of the original session. Portable JSON backups preserve the port's own RNG position and milliseconds.
- Desktop starts fullscreen. Browsers can require a gesture for audio or fullscreen. The [desktop checks](validation-2.1.0/desktop.md) cover native Windows, Wine, Linux and both Mac architectures. Safari on a physical iOS device remains unverified.

The game packages omit the native research image and analysis tooling. The optional validation harness reads that image separately. Neither the port nor the harness changes the original installation.
