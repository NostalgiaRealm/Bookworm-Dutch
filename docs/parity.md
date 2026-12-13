# Source parity for version 2.0.0

See [recompiled routines and host responsibilities](recompilation.md). Earlier platform and package reports refer to the version they tested.

This port targets the activated Dutch edition supplied by the owner. The owner explicitly excluded the defunct online score service. Registration/trial restrictions and obsolete update services are outside this activated-game port. No percentage is assigned without an exhaustive synchronized replay.

| Area | Implemented and checked |
| --- | --- |
| Dutch content | Original full dictionary, bonus list, localization, letter values/frequencies and Qu expansion. This edition has no definitions database. |
| Rules | Both modes, 52-cell hex adjacency, scoring, bonus escalation, reward combinations, level/rank tables, resistance, fire/countdown, shuffle safeguards, game over. Later REA corrections cover native refill draw order, fire-letter rerolls, deferred first bonus word and longest-word ties. |
| Profiles and saves | Local players, independent mode saves, tutorial/hint preferences and all four score tables. Existing 1.x saves carry over on the same origin. The website can also copy saves from the separate JavaScript Classic site, automatically for an empty library or by explicit import for existing players. Portable JSON backups move progress between website origins and desktop installations. Imports add copies instead of replacing existing players. |
| Original save compatibility | Original v3 DAT import/export, lossless unchanged file round trip, new exports, Wine/Windows registry profile/preferences/high-score import/export. See [format evidence](native-save-format.md). |
| Screens | Original title/menu/board/tutorial/high-score art and bitmap fonts. Options use original panel/button/slider/checkbox artwork. Level/game-over books use original fonts, ranks, banners and continue footer, with native falling/bounce/reveal timing. |
| Audio | Original selection and bonus-word sound mapping, notes/chomps/falls/flames, reward voices, module music and danger/game-over tracks. Ogg plus MP3 compatibility fallback. Queued gameplay sounds follow the paused visual clock; UI sounds remain responsive. |
| Animation | Recovered Lex sequences/springs/arbitration, feeding/drop physics, native fire-sheet crops and overlay periods, gem glow, scramble/superbonus spin, bonus-panel slides/arrows/glow, burn delays/particles, floating-text fade and staged game-over flash. See [animation evidence](animation-evidence.md). |
| Mobile | Tap/drag selection, portrait board/tutorial/summary controls, landscape original composition, state-preserving rotation and safe-area handling. Actual Android emulator Chrome and WebKitGTK runtime checks passed, in addition to Electron viewport checks. |
| Selection | Translated native pointer handlers for inclusive backtracking, click branch repair, deferred tail-click submission, final release hit testing, outside-release clearing, and original invalid-selection sound behavior. See [input evidence](selection-evidence.md). |
| Desktop/web | The 2.0.0 website, Linux AppImage, unpacked Linux build and Windows build under Wine 11.15 passed gameplay checks. The ZIP and tar contents matched their corresponding build directories. See [release validation](recompilation.md#verification-on-december-13-2026). |

Remaining boundaries are explicit rather than silently approximated:

- Original saves do not serialize the shared global RNG cursor or the process-global previous-letter and refill-level caches. The port preserves the saved board and all decoded fields, but cannot recover information absent from the file. Saved play-time counters are retained to native whole-second precision. Native arithmetic and known gameplay draws are reproduced; visual RNG consumers and wall-clock activity still prevent a promise of identical future boards across both programs.
- Exact equality of every pixel, random particle, voice selection and rare state has not been established by synchronized native/port replay. Numeric behavior recovered from static analysis is distinguished from runtime validation in the evidence ledgers.
- Exported DAT files are structurally validated and unchanged originals round-trip byte-for-byte. Edited exports have not yet been loaded through the original native game's UI in this environment.
- Browser fullscreen/audio remain subject to browser gesture and platform rules. The desktop launches fullscreen; web fills its viewport and requests fullscreen on the play gesture. Separate browser-origin/desktop data can now be transferred with backups.
- WebKitGTK is not physical Safari/iOS, and running the Windows executable in Wine is not native Windows validation. These exact platforms remain unverified.

The original installation is not modified. Evidence files, runtime reconstruction and reverse-engineering tooling are excluded from the game distributions. No original DLL is loaded by the port.
