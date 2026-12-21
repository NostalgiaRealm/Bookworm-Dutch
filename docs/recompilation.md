# Bookworm Dutch 2.0.1

Version 1 implemented the rules in JavaScript. Version 2 uses static recompilation for gameplay. The build translates the supplied Dutch x86 instructions into WebAssembly. Both the website and Electron load this module before starting the game. There is no JavaScript rules fallback.

## What runs where

| Area | Original entries | Browser integration |
| --- | --- | --- |
| Deal, MT19937, weighted letters | `41d520`, `474560`, `4745a0`, `41d0f0` | [native-board.js](../src/native-board.js) maps the staggered board and saves each game's random state. |
| Mouse and touch | `423520`, `423750`, `429970`, `4233b0` | [native-input.js](../src/native-input.js) maps the selected list, widget callbacks and sound slots. [selection.js](../src/selection.js) keeps the gesture mode between events. |
| Word construction, Qu, lookup, score and levels | `41fcd0`, `41fdb0`, `437ea0`, `41e400`, `41cca0` | [native-words.js](../src/native-words.js) lays out MSVC strings and a balanced search tree containing the Dutch dictionary. |
| Submission and statistics | `429120`, `41fbb0`, `4284c0`, `421870` | MouseUp queues a submit request. The controller then enters the translated SubmitWord body using a fresh board. Keyboard and button submissions use the same body. |
| Burning, refill, rewards and shuffle | `421df0`, `424e30`, `425480`, `4253a0`, `428730` | [native-board.js](../src/native-board.js) reads results and stable tile identities, resolves deferred holes and queues presentation events. |
| Action | Four instruction ranges within `4256f0` | [native-action.js](../src/native-action.js) drives the [original branches](../original-game-decompiled/docs/action-fragments.md) at 10 ms per game tick. |

The browser host still manages the game clock, screens and level transitions, animation, canvas rendering, audio playback, persistence and platform input. It filters illegal paths, handles invalid words and shuffle refusals, and schedules the first bonus word. Native log, particle, widget, string formatting and OS callbacks have host boundaries. The code targets gameplay in the activated Dutch edition. It does not execute the entire Windows application or reproduce the original window system, installer, registration, updates or defunct score service.

The portrait layout, larger touch controls, landscape composition, gesture-based browser fullscreen and audio unlock, fullscreen desktop preference, mobile rotation, tutorial, B tile artwork and icons remain. Profiles, four local score tables, separate mode saves, portable backups, original DAT and registry interchange and MP3 fallback remain in the host. The stored profile key and save schema deliberately stay at version 1 so existing games resume. A resumed game can draw different future letters than 1.0.1.

## Reproducing the translation

The compiler in [tools/recomp](../tools/recomp/) adapts the KAO the Kangaroo Recomp fork of RedCat SuperKarts, derived from RedCat Spookkasteel, Maisy's Playhouse and A2 Racer 4. It reuses their x86 analysis, instruction lifting, register and x87 conventions, control-flow structuring, runtime helpers and binary encoder. Bookworm has its own entry points, callbacks, constant ranges and object layouts. The build needs no sibling checkout.

The input comes from the owner's reconstructed Dutch runtime image, SHA-256 `e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27`. [The whole-image Ghidra export](../original-game-decompiled/docs/coverage.md) identified 6,662 functions and recovered 6,661 C bodies. The one failed C export at `004c453d` is outside the translated set. The compiler consumes original machine instructions directly. Pseudocode supports inspection and boundary checks.

- `npm run recompile` lifts [the recorded code and data spans](../tools/recomp/bookworm-x86.json) with Capstone. Only the resulting [Wasm](../src/generated/bookworm.wasm) enters the website and Electron runtime. See [build prerequisites](builds.md).
- `npm run check:recomp` compares a fresh translation to the checked-in module without writing. Missing code, unsupported instructions and mismatched outputs fail the check.
- `npm run check:recomp -- --capture` also verifies the spans against the local `docs/Bookworm.runtime.dll` and [Ghidra export](../original-game-decompiled/README.md). To change the native entry set edit [build.py](../tools/recomp/build.py) and run `npm run recompile -- --capture`. Review the span and module changes together. The original image and private corpus stay local.

[recomp.js](../src/recomp.js) instantiates a 32 MiB linear memory. Each call uses the original register/stack convention. Each board operation reconstructs its temporary objects, then copies the results back into the existing serializable game. The 2 MiB temporary arena resets between operations. The 16 MiB dictionary region is reused across calls. No native pointer is stored in a save.

## Verification on December 13, 2026

The initial 2.0.0 website and release packages contained `index-BUqlNKIx.js` and `bookworm-w4crro4b.wasm`. The Wasm SHA-256 was `625e2eac11c65d11f51b664aca044ba63cd8477b91841512540cd1760ed0a669`. Regenerating from the verified full image and from a clean source copy produced identical bytes.

| Check | Result |
| --- | --- |
| Source and clean copy | All 96 Node tests passed in both. Chromium passed 47 pointer assertions using a temporary profile. |
| 1.x saves | Loaded Classic and Action states produced by revision `d7326d8` with seed 42. The full serialized states survived restore unchanged. Both still scored FISCUS at 1,140 points. |
| Linux Electron 44.7.2 | Private app protocol, fullscreen, tutorial preferences, all four local score tables, Classic and Action play, pause, level and game-over screens passed. The native DAT fixture round-tripped all 20,695 bytes. |
| WebKitGTK 2.54.3 | Static HTTP build passed portrait and landscape, rotation, resume and Ogg/MP3 decoding. The 390 × 844 viewport held all 52 tiles with 53.55 CSS pixel targets. |
| Android 16 emulator, Chrome 134 | Touch drag, word submission, tutorial, rotation, reload, sound, music, backup controls and keyboard entry passed. Minimum tile sizes were 56.5 CSS pixels in portrait and 48.9 in landscape. Autocorrection is disabled for player names. |

### Release packages and website

The [2.0.0 checksum manifest](validation-2.0.0/SHA256SUMS) covers the four downloads. The web ZIP matched all 377 files in `dist/`. The Windows ZIP and Linux tar archive each matched all 72 files in the respective unpacked build. Both ZIPs passed CRC checks. The AppImage and both unpacked desktop builds contained identical `app.asar` archives. Every bundled file from `dist/` and `electron/` matched the local build.

Both Linux builds and the Windows package under [Wine 11.15](windows-validation.md) passed gameplay, fullscreen, tutorial, save, backup and high-score checks. The Windows build was tested with the Wine compatibility switches. The 2.0.0 checks did not cover native Windows or physical iOS. The [2.1.0 checks](validation-2.1.0/desktop.md#native-windows-and-macos-results) later covered native Windows and both Mac architectures.

The [live game](https://games.nostalgiarealm.com/bookwormdutch/) kept its previous origin and path. Both HTML URLs matched the package with the configured nginx social tags, and every asset matched over HTTPS. Chromium loaded the Wasm module and resumed a 1.0.1 Classic save with the same game ID, all 52 letters and 240 points. Submitting another word raised the score to 480. A fresh profile showed the tutorial, scored a word and displayed all 52 tiles in portrait mode.

### Version 2.0.1 save transfer

An upgrade from the archived JavaScript 1.0.1 site or Linux desktop app retained both modes, player data, scores and game IDs. Both modes resumed and scored additional words. These upgrades use the original storage key.

The [Classic site](https://games.nostalgiarealm.com/bookwormdutch/classic/) has a separate library. The updated website validates it with the same checks as a portable backup. An empty recompiled library takes a copy, and a populated one offers **Bewaren / importeren → Uit Classic importeren**. Cancelling leaves the current player intact. Confirming creates separate player copies. See [transfer tests](../tests/classic-import.test.js). The [2.0.1 packages](validation-2.0.1/README.md) include this change. The original 2.0.0 downloads remain available.

## Recompilation coverage and limits

The initial 2.0 translation covers 74 functions and four bounded Update fragments, containing 5,479 x86 instructions excluding the synthetic fragment exits. This count includes supporting library code. It is not a percentage of application coverage.

[Unicorn checks](../tools/validation/native-board-unicorn.py) execute the original image independently of the recompiler. With the local image and Python Unicorn bindings, run `python3 tools/validation/native-board-unicorn.py`. [Regression tests](../tests/native-board.test.js) check the corresponding board, RNG hash and cursor, spawn heights, and fire outcomes. The same test suite checks native entry traces and 6,000 submissions across three repeated batches of 100 games. The observed temporary high-water mark was 12,480 bytes in each batch. This measures the Wasm arena only.

Position, score and sampled draw sequences are testable independently. Exact synchronization of all visual random consumers, native frame scheduling, rare effects and every game state remains unverified. The host resolves burn holes while displaying queued animations. Original save files omit some process-global RNG data. See [parity notes](parity.md).
