# Native save and registry interchange

The port reads and writes the supplied Dutch Bookworm Deluxe version-3 `.dat` format. `src/native-save.js` contains the bounded parser, serializer, and registry importer/exporter. It never writes into the original installation or Wine prefix. Exports return bytes for the application to download.

`importNativeSave(bytes, {dictionary, profileName})` returns `{state, profileName, mode, format, warnings, nativeDocument}`. `exportNativeSave(state)` returns a `Uint8Array`. A profile name belongs to the containing native `players/<name>` directory and registry, not the `.dat` payload. The importer accepts `ArrayBuffer` and typed-array views.

`importNativeRegistry(textOrBytes)` returns `{profiles, activeName, settings, scores, warnings}`. It recognizes Wine registry text and Windows UTF-16 registry exports, reading only `Software\PopCap\BookWorm`. Its profile records have `name`, `hideTutorial`, and `showHints`. Registry files contain no active boards. `exportNativeRegistry(library)` returns a UTF-16LE Windows `.reg` file with a BOM. Downloading that file does not apply it to the registry.

## Evidence

The target is `docs/Bookworm.runtime.dll`, the reconstructed activated Dutch runtime image. Its SHA-256 is `e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27`. The format was recovered with REA and Hopper. The `docs/parity2-0x*.txt` files retain the evidence ID, pseudocode, and assembly. Assembly resolves decompiler fragments and incorrect inferred stack arguments.

| Function | Observation | REA evidence |
| --- | --- | --- |
| `0x420330` | Save entry point, header, object ordering, cleanup of transient effects | `ev_8bd01d02b68ff26510be28e678e357fc7c1c5ccb432ab7e82ae986ce9db02bcf` |
| `0x422330` | Matching load sequence, version checks, restored board and controller fields | `ev_1ac99695e4fb14be59b70576aa33c112e1e63f5c10924aba7a3df8c9d0e1132b` |
| `0x41c4c0` | Fixed 191-byte tile payload | `ev_bf882aa31de118f4ddd678065a9f7bde1e1a0f93e11441f55b79accb7a8c402f` |
| `0x41e2b0` | Twelve statistics integers, two length-prefixed words and their scores | `ev_f87cfac35f28bda2b4f0416e08d9f35a50b62fa58fc8f84b26db483e3d4e4de6` |
| `0x41e490` plus its assembly tail | Selected word, flag, six type counts, tile count and score | `ev_c6a16b673eee85270b7f19907e2ccbf95c1d3cffe1281fb67e93d524323350a6` |
| `0x475f10` | RNG serializer copies exactly 624 32-bit words | `ev_2252c5b37b23160d77b4bfdc78bb4cd78dd787784d2332f7c866ac8995111a3a` |
| `0x4458a0` | Progress display, 33 fixed bytes followed by its effect container | `ev_94e0585462db008ec8ec643aa657badfdd34d50e143144cb4fd84c6178bbf867` |
| `0x43b970`, `0x43bb30` | Effect container RNG blocks and element counts | `ev_b98dd703c82388f31165400449533a9b8bf8b01a6ee1ab150ebafc3d1cb602dc`, `ev_b2acc468bafe0450d8ebfef808f999cc0e51be56a6fdf1bb151e7d7bef5251c2` |
| `0x442620` | Lex save writer at vtable `0x4e6470 + 0xb0` | `ev_1c5db1f91dc8d15373486dbc1c43343cc21d1f2345f5b3dd8812855ae46598aa` |
| `0x42bfb0`, `0x431e30` | Registry score writer and reader, four `REG_MULTI_SZ` tables | `ev_d8cdc867e3c456721378f6ae18ace760714cc2224553de3e2e6b3862ed0bcf64`, `ev_7239ffade1fa0bd7ec49b13c18bbe694ee265fa29a725a7c1ee7a18435b2b0e5` |
| `0x41fbb0` | Statistic field meanings; longest-word ties retain the first word | `ev_2fd0e7a185f79f881499f73d4382438e7d266402f8df83051cc1b19c8a017d73` |

## Binary structure

All multibyte numbers are little-endian. Strings are a signed 32-bit byte length followed by that many bytes, without a terminating NUL. Native game words use ASCII letters. The header is `i32 version=3`, `i32 mode` (0 Classic, 1 Action), `u8 activated dictionary flag`, and a length-prefixed 2,496-byte RNG block.

The board follows in native row-major order: eight rows × seven columns, each with a one-byte presence flag and, when present, a 191-byte tile. Row zero has no tile in even-numbered columns. Tile fields include native column/row at object `+0x30/+0x34`, ASCII letter at `+0xa4`, tile type at `+0xe8`, and remaining fire resistance at `+0xec`. Native logical x coordinates start at 233 and increase by 57. The port converts to its 52-cell column-major layout.

The remaining payload serializes progress/effect objects, controller state, selected tile coordinates, fire buffer and flags, current/previous word objects, total and current-level statistics, bonus word and counters, transient tile references, action countdown, Lex, final controller fields, and a final encoded animation curve. Every byte of the supplied 20,695-byte fixture is consumed. Unknown visual fields are retained; a changed/new export resets the verified gameplay fields and stationary tile placement. The original save entry point clears effect collections first. A file that contains a nonempty collection is rejected explicitly instead of guessing its polymorphic layout.

| Native object field | Port state |
| --- | --- |
| Total stats `+0x08/+0x0c/+0x10/+0x14` | score, words, letters, tiles |
| Stats `+0x18/+0x1c/+0x20/+0x24/+0x28` | fire/green/gold/sapphire/diamond tiles cleared |
| Stats `+0x2c/+0x30/+0x34` | burned tiles, shuffles, bonus words |
| Stats `+0x38/+0x54`, `+0x58/+0x74` | best word/score, longest word/score |
| Board `+0x1a8/+0x1b0/+0x1b8` | fire buffer, first random fire, reward streak |
| Board `+0x2fc` | bonus word |
| Board `+0x3a8` | Action ticks remaining in the 1,000-tick cycle |
| Board `+0x3ac` | bottom-fire countdown |
| Board `+0x434` | zero-based native level |
| Board `+0x184/+0x188/+0x18c` | last completed level seconds / accumulated completed-level seconds / current level's paused segments in seconds |

The original fixture's uninitialized sapphire/diamond counters contain impossible values despite zero tiles/words. Import normalizes those exposed counters to the recorded total tile count, while unchanged export still preserves the original bytes exactly.

Native score tables are `Classic` and `Action` pairs of name/decimal score; `Best` and `Longest` are triples of name/word/decimal word score. Imported word-only records carry `nativeTable` so they do not become fictitious Classic score entries. A score's level is derived from the native level thresholds because the registry does not store it.

## Verified behavior and boundaries

The unchanged original fixture round trips byte-for-byte. Its SHA-256 is `710e9055dc0f237b24d4aa992b603122a030011ec526794ea25c3f85b1c20ef0`. The fixture contains a board and selection, not the player's name. `src/native-save-template.json` is a separately sanitized zero-score game with a deterministic seed, cleared selection and words, and zero statistics, used to construct new saves. It does not embed an executable.

Tests cover the original fixture, new Classic/Action saves, edited variable-length words, all reward types, damage, selected tiles, score/level/bonus/action state, malformed and truncated data, Windows/Wine registry forms, and all four score tables. The [version 2.1.0 native reader check](native-reader-210.md) adds an independent test of the exported bytes.

The original Dutch x86 code restored both edited Classic and Action saves in emulated memory. Both restored HET on three selected tiles, 4,210 points, level 2, 125 seconds in total and 55 seconds on the current level. The Action timer had 828 ticks left. The harness stops at the file-close call.

In a [separate Windows XP check](validation-2.1.0/original-game.md), the Dutch Zylom 1.30 trial opened both 20,702-byte exports through **Verder**. In each mode HET raised the score from 4,210 to 5,020. After a full exit and restart, BED raised it to 5,260. The game wrote two 20,700-byte saves. Both live websites imported each file and returned identical bytes on download before further play. After another word and a reload, both sites retained 5,590 points in Classic (JOU) and 5,620 in Action (OCH).

The original format has unavoidable missing data. Native `0x474560` and `0x4745a0` keep the MT position in global `0x5086a0`, shared by the separate gameplay and effect generators. `0x475f10` and restore `0x474d70` serialize/copy only the 624-word array, omitting that global cursor. The import uses cursor 624 as an explicit deterministic restart choice, not a recovered value. The global previous-letter cache and the last-refill-level global at `0x507288` likewise cannot be recovered from this file. Import initializes the last-refill level to1, corresponding to a fresh native process. Board `+0x3e8` is a keyboard highlight value, not that global, and export clears it. Future random outcomes are therefore not claimed to match a live native session. The board, score and recoverable controller state are retained. Pure port JSON backups retain the port's full RNG state and millisecond elapsed time.

Elapsed time **is** recoverable at native whole-second precision, correcting an earlier analysis note. Writer `0x4206b1–0x4206df` and loader `0x4225cb–0x4225f6` preserve board `+0x184/+0x188/+0x18c`. Pause handler `0x41f260` (REA `ev_fa82e15d977075ed430f7b6a97e1390052f44b80cf56ed5792eee2dae41f6013`) adds the current tick segment divided by1000 into `+0x18c`; new-level handler `0x421840` (`ev_eb9658456f49f65244c00e698c67876a627f6a3101e66a06d12b02c3f610ffde`) clears it. Book creation `0x41dfb0` (`ev_4fb4f3f22e7fe86a40fe4a5d401539d398759bf05f60ef64d7ef87282918c126`) snapshots the level into `+0x184` and adds it to `+0x188`. Active saves therefore restore current-level milliseconds as `18c*1000` and total milliseconds as `(188+18c)*1000`; open result books already include the current level in `188`. The real initial fixture contains6seconds, now retained. Export writes these three fields and completes transient book presentation.

The full-list bonus-word rejection loop now consumes a draw for each rejected candidate, with the native finite limit equal to the bonus list size. This closes a verified gameplay draw difference without claiming synchronization of all visual random streams.

Refill RNG ordering has also been corrected from `0x424e30`: one `%64` spawn-height draw for each of seven columns, missing tiles created bottom to top, an additional letter draw for new fire tiles (with no green roll), and one `%80` spacing draw per new tile. Incoming tiles expose `spawnY` for the renderer. The reward draw follows refill, as it does in `0x429120`. Native update `0x425781–0x425798` delays the first visible bonus until at least one word has been submitted in level2; the engine now follows that condition.
