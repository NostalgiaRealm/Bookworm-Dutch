# Native mouse selection audit

Version 2.0 executes the original handlers and receives their sound IDs in [native-input.js](../src/native-input.js). See the [recompilation guide](recompilation.md). The following notes describe the earlier analysis that informed this integration.

Native-code audit on 2026-10-14; documentation and source tests checked again on 2026-12-04. Target: `Bookworm.runtime.dll`, SHA-256
`e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27`.
The target was reconstructed from the isolated Wine process's decrypted image; REA classifies it as shipped-artifact evidence. The audit is static analysis, not a recorded native input replay. The resulting source changes are in `src/engine.js`, `src/selection.js` and `src/main.js`. The archived version 1.0.1 build report predates these changes; the pointer validation below exercised Vite source, not rebuilt distribution packages.

## State and entry points

Board vtable `0x4e0920` has MouseDown at +0x68 (`0x423520`), MouseUp at +0x6c (`0x429970`), and MouseDrag at +0x74 (`0x423750`). Byte read evidence: `ev_13ce92981fc746e60bcebaa4e6b2871e4088a89afa78d9c4349cc7d9e18e5a69`.

Selection is a linked list at board+0x198 (sentinel +0x19c, count +0x1a0), with each selected tile marked by byte +0xa6. The mouse selection state at board+0x194 is:

| Value | Meaning recovered from branches |
|---|---|
| 0 | Fresh selection / suppress this release's submit. A release over a tile promotes nonempty selection to 1. |
| 1 | Click selection. Release keeps the selected path. |
| 2 | Drag has encountered a different tile. Release attempts submission. Invalid submission is silent. |
| 3 | Explicit submit armed by clicking the selected tail (or native double-click branch). Release attempts submission. Invalid nonempty submission plays buzzer. |

Initialization is zero at constructor `0x424c46`; full clear `0x4211f1` sets zero; successful submit `0x4298e7/0x429913` sets zero. Invalid submit resets to one at `0x429939`.

## Mouse-down

The normal board handler first unpauses at `0x42353a..554` when its pause counter is positive, then otherwise ignores input when board+0x190 is nonzero. Negative native click count denotes the right button: it clears selection and returns (`0x423562..596`).

For a left click, `0x41cdf0` resolves the hit tile using the tile's actual x/y coordinates. Down ignores a tile if that tile or any tile below it in the same column is marked +0xb0 == 1 (`0x4235b0..5e9`), the active burn/removal flag.

With a normal nonzero selection state:

| Click target | Native result |
|---|---|
| First selected tile, path length >1 | Truncate to that first tile, keep it selected, set state0. |
| Sole selected tile | Clear selection, set state0. |
| Last selected tile, path length >1 | Preserve path and set state3. Do **not** submit yet, even if valid. |
| Earlier selected tile other than first | Truncate inclusively through the clicked tile. |
| New tile adjacent to current tail | Append tile. |
| New tile not adjacent to tail, but adjacent to an earlier selected tile | Search path backwards, trim after the nearest ancestor adjacent to the new tile, and append the new tile. |
| New tile adjacent to no selected tile | Clear old path and start a singleton at the new tile. |

The selected-target check in the backwards scan permits inclusive backtracking regardless of its current distance from the tail. The earlier selected target is recognized before the adjacency search has to reach it; helper `0x4233b0` handles the inclusive truncation itself.

With nonzero selection state, the native click-count >1 branch (`0x4235f9..62b`) arms state3 for any hit tile when selection count >1, or clears a path of at most one tile. State0 bypasses this branch (`0x4235eb..5f3`), so a fresh empty selection starts at the hit tile even when the OS click count is greater than one. There is no dictionary-validity check in the down handler.

## Drag

At `0x423787..7d5`, drag requires a nonempty path and a hit tile different from the current selected tail. It sets state2 **before** checking adjacency. Therefore entering a nonadjacent tile can arm release submission without extending the path. If the hit tile is adjacent to the tail and is not actively burning, it calls `0x4233b0`.

That helper finds a previously selected target, clears flags from that target through the tail, erases that suffix, then re-appends/reselects the target. The observable path is inclusive: dragging back to B in A–B–C produces A–B, not A. A previously selected but nonadjacent tile is ignored by the drag adjacency check; click behavior is intentionally more permissive.

There is no distance-based dead zone in the board handler or captured-widget dispatcher `0x44e080`. Moving within the same tile, outside all tiles, or across a tile boundary gap leaves the selection untouched. Only entering a different hit tile arms state2. Hit testing uses half-open rectangles `[x,x+57) × [y,y+57)`, with 57.0 recovered from `0x4e08d0`.

Windows dispatch `0x484040` processes mouse-message coordinates (0x200 through 0x206) through drag when either held-button flag is set (`0x4846ef..730`), before handling the specific button event. Thus mouse-up performs a final drag at its release coordinates before release. `SelectionGesture.end()` preserves this even when there was no intervening pointermove.

WidgetManager `0x44f6a0` retains the pressed widget; `0x44e080` forwards drag to that captured widget; `0x44eb00` forwards release then clears capture. There is no tile-line interpolation: the board acts on hit tiles delivered by input events. OS message coalescing/latency is outside this static audit.

## Release and invalid submissions

`0x429970` performs hit testing again, independent of which selected tile is the tail.

- Right-button release or release over **no tile** clears the complete selection.
- Release over a tile in state0 keeps the selection and promotes a nonempty path to state1.
- Release over a tile in state1 leaves selection unchanged.
- Release over a tile in state2 or state3 calls `0x429120` whenever the path is nonempty, irrespective of validity.
- The score/popup coordinates passed to submit come from the **last selected tile's x+28,y+28**, not the mouse position or the release tile. 28.0 is stored at `0x4e0bc8`.

The submit failure branch `0x42991b..939` retains the selected path. Only state3 plus a nonempty path plays sound16 (buzzer); state2 invalid drag is silent. Both reset to state1. Successful submission clears the path and resets state0.

Native burn flag +0xb0 is assigned 1 at `0x421f2e`, with the 20-tick delay set at `0x421f3a`. Down blocks active burns below the target as well as the target itself; drag only checks the target. Broad global animation input locks in a port can mask this distinction and are not equivalent by themselves.

## Differences in the port at audit start

The inspected `src/engine.js` used `slice(0, existing)`, excluding the backtracked-to tile, and restarted immediately on any nonadjacent click. `src/main.js` submitted a valid selected tail on pointerdown, armed drag only after accepted adjacency, submitted dragged valid words even when released outside tiles, omitted a final release-position drag, and used the current pointer coordinates for score labels. These differences are corrected in the source; this paragraph records the pre-fix comparison.

## Source implementation and checks

`SelectionGesture` models press, drag and release separately. The engine distinguishes click branch repair from drag adjacency. Mouse down uses `MouseEvent.detail` for native-style click counts; touch uses single-press intent with the same path rules. Browser pointer cancellation, lost capture and dialog opening discard pending gestures without submitting them and retain the highlighted path. Right-click discards the gesture and clears the path. `end()` returns an action for the UI; it does not submit a word directly.

On 2026-12-04, `node --test --test-reporter=dot` passed all 72 source tests, including 14 focused input tests. They cover inclusive reversal and forward continuation, loops, sole-letter clearing, click branch repair, ignored nonneighbors, deferred tail submission, final release coordinates, invalid-release feedback, outside clearing, interruption, Qu words and multiple clicks.

The retained `pointer-validation.json` records a passing `npm run test:pointer` run on 2026-10-14 at 19:08 UTC: 47 state assertions using trusted Chromium mouse/touch events in landscape and 390×844 portrait layouts, including held-button verification and touch cancellation. Its `sourceScripts` field identifies `src/main.js` loaded through Vite. That historical runtime check was not rerun for this documentation update, and it does not validate the older packaged builds.

The existing broad animation input lock remains a platform implementation boundary; exact selection during individual native burn/removal phases has not been reproduced by this change. OS event coalescing and cancellation also differ from the historical Windows message loop. The ordinary idle-board selection rules above are reconstructed from the original code.

## Evidence index

Focused dossiers contain provider pseudocode and assembly. Hopper split the middle of MouseDown into `0x4235d0`; read its supplemental dossier and the contiguous disassembly rather than treating that artificial function boundary as source structure.

| Function / observation | Evidence ID |
|---|---|
| 4233b0 inclusive selection helper | ev_fdd1c3f2fcf52d88001b63cbbb72615ad3d07ed6c5b10331e85d338489e979a7 |
| 423520 MouseDown | ev_371f20251986a8eaea16b1bba84dc42af75a4f8250f1467a91bacdbee8019726 |
| 4235d0 split down burn check | ev_4a3babb87751eb53d57d7749405f1b9e8bf41b249177daaf687d53302d8b06ff |
| 423750 MouseDrag | ev_7f16e4044555bc4f317969033755b25ffee716b038211713f3c8e9702d8cc536 |
| 429970 MouseUp | ev_a56f3e4af68544ccf99eeafc0dcda43b02632fe220b1da1a0f57ebb8be12991e |
| 41f340 trim after ancestor | ev_2cf0fe238c3f10fc46cbc04735597bbea0145b4ffac166438a8b739cb08f6d0f |
| 41d2d0 deselect flag | ev_6cf5833ed835a96226a3e930492b444471dfd4c92ef0715861eb2878557b88dd |
| 41e640 apply callback over suffix | ev_141ff7e700cb2ecbd1a48629a7388c8e91fd536c3a69d7a38eaf5be537012fd8 |
| 41ee00 erase linked-list range | ev_f556ebc5d7cdd0bbf8e3c3221d6c28b4bec13f4c3cb91a8df2189abb6598539e |
| 41cdf0 hit test | ev_ed94c7bb08be73bb74fa87eec69a60ef266bab68260c3fd8c1de1695a7d7d163 |
| 41c450 six-neighbor adjacency | ev_f11016f153190b2131e6d099d55c054c58554b48e21fd0de0efba521248d6c6c |
| 429120 submit | ev_15ae8ffb951871a9654cdc7bdf83a6bcaab9ab508101c938d03ec2337eba8fbe |
| 44e080 captured drag | ev_d0a50c1a2f013ecf531d4c3651628ee6c1d9736caa112058143c17e23779f12c |
| 44eb00 captured release | ev_918cd3f4a80fd231231835c203d47fb5983efdb4baff7090e6e58f32e5bb564a |
| 44f6a0 captured down | ev_66e1cde43d1b93d9e21c36e6a3598de237b466061a0c2344603c60ecb4c73dcd |
| 484040 Windows event dispatch | ev_59b61e36224dcfb2c897c60abbff03e3d6c3362af4ea454c2177d23763b81aa7 |
| 421df0 burn scheduling | ev_a7c992099296c27d2b2d4900d8e78f04a038ab2aace541d3721c8f01e3d687dd |
| hitbox57 bytes | ev_9cbd4bf7b15fd37c62ccf3d51e2e4c84223c544eb2c8d7b943a501011752271e |
| center28 bytes | ev_33179165e028cd00fc6f32a54fe1cb8f8f95f60722f7ef623b7a188d43044e30 |

The full session is retained as `selection-analysis.rea.json` and `selection-evidence.rea.json`; text dossiers are `selection-0x*.txt` and `selection-support.txt`.
