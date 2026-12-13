# UI and sound reconstruction evidence

Version 2 receives selection sample IDs from the translated original widget callbacks. The JavaScript audio host plays slot 13 as `nextselect` and slot 15 as `bonuscomplete`. The [input checks](../tests/native-input.test.js) exercise the ordinary, fire and reward cases. The platform adaptations below remain in the host.

The source is the Dutch installed game identified in `rules-evidence.md`. REA inspected `Bookworm.runtime.dll`, reconstructed from the isolated Wine process's already decrypted image. This is static analysis of runtime-derived code, supported by original screenshots, not a claim that all presentation behavior has been dynamically replayed.

REA snapshots: `ui-sound-analysis.rea.json` (reusable analysis) and `ui-sound-evidence.rea.json` (40 recorded observations). The renderer and animation ledger provide the later animation investigation separately.

## Tile selection

Function `0x4233b0` calls sound slot 13 for normal selection and slot 15 when the resulting valid word contains a reward tile. The table at `0x507548` resolves those slots to `nextselect` and `bonuscomplete`. The port previously used `up1`–`up9` during selection; that mapping was incorrect. REA evidence: `ev_fdd1c3f2fcf52d88001b63cbbb72615ad3d07ed6c5b10331e85d338489e979a7`.

Relevant slots: 4–12 = up1–up9, 13 = nextselect, 14 = wordcomplete, 15 = bonuscomplete, 17 = piece_hit, 18 = chomp, 19 = flametile, 20 = warning, 21 = tileburn, 23 = goldtile, 25 = redtilecleared. All sounds are converted from the original supplied audio. Feeding timing is documented by the later animation analysis.

The later [mouse-selection audit](selection-evidence.md) reconstructs the native down, drag and release handlers. In the current source, backtracking retains the hovered letter; clicking a new letter can branch from an earlier selected neighbor. Pressing the selected tail of a multi-tile path waits for release, allowing the word to be extended. Clicking the sole selected tile clears it. Release outside all tiles clears the path. Different nonadjacent hits arm drag release without adding a letter, and the release position receives one final drag hit test. Invalid drag releases stay quiet; explicit invalid tail clicks play the original `buzzer`. Score labels from pointer submissions originate at the selected tail. Mouse and touch share the path rules; native-style multiple-click counts apply to mouse input. Capture cancellation retains the highlighted path without submitting it.

## High scores

Render function `0x43da10` uses `backdrop_fame` and the original Legacy Serif font. It displays ten Classic scores, ten Action scores, three best-word scores and three longest words simultaneously. Text coordinates in the 640×480 original:

- Classic: baseline `152 + 27×row`, score right-aligned at x96, name at x106.
- Action: same baselines, name right-aligned at x538, score at x545.
- Best words: centered at x320, baseline `122 + 36×row`; player/value on the following line.
- Longest words: baseline `287 + 36×row`; player/value on the following line.
- Continue: lower central plaque; historical Internet Scores: upper right wreath.

REA evidence: `ev_16bd88bd08b1c26e326f0af6c4575b4ba3d66be2d124451ede617790ee43ac1e`. The port retains independent leaders when pruning local score history and highlights the current completed game's entries. The defunct online service is deliberately excluded at the owner's request. Its wreath remains part of the original background artwork, with no interactive online button or submission.

## Tutorial

The port uses `backdrop_help`, its four original illustrated steps, the five original topic buttons, Dutch localized text and the “do not show again” checkbox. The preference is per profile. Phone layout rearranges the same illustrations and captions vertically, with a topic selector and larger controls.

Original tutorial render: `0x43f60c`, REA `ev_edb40574cb429472ee847c3a5024043ee9a5ee2e99b1e356a05ab9a9586a0eb3`; topic selection: `0x43f2b0`, `ev_3233b8f67c9b67b01c5a397403a266d8e90cb070d9a9696b3388e9343db3cda0`.

## Deliberate platform adaptations

The original board coordinates remain authoritative for selection. `layout.js` translates those coordinates into a 420-unit portrait stage. The archived 2026-10-14 Electron and WebKitGTK reports measured all 52 tiles at a minimum of 53.55 CSS pixels in a 390×844 portrait viewport; that measurement does not guarantee a minimum size on every device. Profile dialogs and help controls are enlarged on phones. Landscape uses the original composition. The browser unlocks audio and requests fullscreen on a user gesture, subject to browser policy. Desktop defaults to fullscreen and restores a saved windowed preference. Browser origins and desktop installations have separate local stores; the backup UI transfers progress between them.

## Summary books and options, second REA pass

`4410f0` selects current-level statistics for a level book and full-game statistics at game over. Its left/right columns are x34/w206 and x256/w204, with the original Scripps bitmap fonts and blue word/rank text. `42bd80`/`42be40` show level/total elapsed time; Total is not the score. The native formatter `42bb90` uses padded minutes/seconds, optional hours and optional days. The port now preserves completed-level statistics and native saved whole-second timers.

`442390` places the 490×390 book at x145/y75 on the original board and draws the original header/footer banners. `440c20` and `440db0` provide its two falling edges (-150/-174), gravity 0.15 per 10 ms tick, floor 75, bounce -0.4 and settling threshold -0.5; the header/footer reveal then advances by sin(phase), phase += 0.03 per tick. The continue control becomes active after the entrance. Lex moves toward (34,204) while the book is open and returns to (60,210) afterwards.

The port uses the original panel, plain option-button, slider and checkbox sprites. Options occupy the original right-hand area; bitmap text replaces browser font approximations. Ordinary options/pause dialogs freeze the game visual clock and gameplay, while books allow Lex and effects to continue behind them. Portrait controls are enlarged for touch.

Original Lex clicks shuffle directly, with the verified refusal conditions. The first shuffle hint is delayed 100 native ticks and waits for an idle board. The installed instructional hints 5–8 have no recovered call-site trigger; the port does not invent automatic popups for them. Their input methods remain available and documented.

## Validation scope

The archived desktop, Android-emulator and WebKitGTK checks dated 2026-10-14 exercised the version 1.0.1 production bundle `index-c-cNHAbN.js`. Desktop reports include pause, tutorial, local scores, backup/native-file dialogs and completed-level/game-over books. They predate the later mouse-selection corrections. `pointer-validation.json`, recorded that evening, validates the corrected Vite source with trusted Chromium mouse/touch events; it is not a packaged-build, Android or Safari retest. See [selection evidence](selection-evidence.md) and [verification](verification.md) for the individual checks and report paths. The documentation review on 2026-12-04 reran the unit suite, not those platform diagnostics.

These are code-evidenced reconstructions. Every profile/dialog state and rare visual event has not been compared pixel-for-pixel against a synchronized native runtime.
