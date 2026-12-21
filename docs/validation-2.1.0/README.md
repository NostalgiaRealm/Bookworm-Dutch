# Bookworm Dutch 2.1.0 verification

Tested on 21 December 2026. The release includes the Dutch recompiled game and the earlier JavaScript game at a separate web address. Classic mode refers to turn-based play in either game.

The [publication report](publication.md) links both releases and records the independent builds from GitHub and GitLab, checks of all 14 downloads and the website deployment.

## Results and scope

- The [recompiled edition](../functional-parity.md) and [Classic website](../functional-parity-classic.md) each reached level-up, a natural loss and high-score entry, followed by a new game and relaunch. Other modes and settings had shorter tests. Rare ranks and every random draw were outside the test.
- [Final browser checks](final-browser.json) and the [earlier baseline and regression checks](browser.json) record input, playable audio, scores, resumes, sampled heap and request limits. Chromium, Firefox and WebKit used isolated profiles. The separate [Android report](android.md) covers Chrome on an emulator. These results cannot establish physical iOS or Safari performance.
- [Staging](staging.json) records browser and HTTPS server responses for the old and new games. Each edition had a clean launch, a returning player and an old tab left running. The check compared the loaded script body with its SHA-256 on disk. It required another scored word in **each** mode after reopening both saved boards. It also checked automatic and explicit Classic import in a separate profile.
- [Desktop checks](desktop.md) covered offline startup and save restoration on Linux and Windows under Wine. [Native runners](desktop.md#native-windows-and-macos-results) on Windows, Intel Mac and Apple silicon also verified fullscreen, scoring and a second word after restart. The macOS downloads have ad hoc signatures and lack Apple notarization and Developer ID signing.
- [The native reader check](../native-reader-210.md) ran the original Dutch x86 save reader on the original fixture, two edited saves and eight downloads after gameplay on the packaged and live websites.
- The [Windows XP playthrough](original-game.md) resumed both edited saves through **Verder** in the Dutch Zylom 1.30 trial. Both games continued after a full restart and transferred back to both live websites. The original activated installation remains unavailable.
- The [archive hashes](SHA256SUMS) identify the six downloadable packages. The [build guide](../builds.md) includes setup, browser builds, desktop packaging and checks. The [hosting guide](../hosting.md) describes the two web routes and rollback.

## Previous versions and hosting

The previous recompiled site used the [2.0.1 release](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.0.1). The old Classic site was the [1.0.1 web archive](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v1.0.1) with a different browser storage key. Its 375 files matched the [preserved isolated edition](../../classic-src/classic-101.sha256). The JavaScript source published later included updated pointer controls and icons. Rebuilding that source alone does not reproduce the archived 1.0.1 bundle. The [historical script](../../scripts/reproduce-classic-101.py) uses the precise release ZIP.

The 2.1.0 Classic build verifies the four archived source inputs and applies the shared support code in an isolated directory. The old Classic manifest and four icon images differ from the new ones. The new build gives these files distinct URLs. A separate local test with DecompressionStream unavailable loaded the loose manifest, submitted AAN for 120 points in the recompiled game and NES for 150 on Classic, then checked both saves. Both sites also worked from a separate HTTPS root at / and /classic/.

## Public switch

The [live transfer log](live.json) records the switch from 2.0.1 and the isolated 1.0.1 site at 09:21 UTC on 21 December 2026. Each test used a fresh disposable profile or continued the same prior profile. The two open tabs played through the change without a reload. All six cases retained the settings, score tables and boards, played music and effects, entered Action and scored in both modes again after a restart. Automatic transfer copied a score of 150. A manual import added another player without changing the source library.

| Edition | Profile | Classic before → after | Action | After restart, Classic / Action |
| --- | --- | --- | --- | --- |
| Recompiled | Returning | 150 → 270 | 150 | 420 / 300 |
| Recompiled | Open | 150 → 330 | 120 | 510 / 240 |
| Recompiled | Clean | 120 → 240 | 120 | 390 / 270 |
| Classic site | Returning | 120 → 240 | 120 | 390 / 240 |
| Classic site | Open | 120 → 240 | 120 | 390 / 240 |
| Classic site | Clean | 120 → 270 | 120 | 420 / 270 |

All 753 ZIP files matched the server tree. The public HTML matched after accounting for the site's existing social preview metadata. Scripts, stylesheets, packages of game data, icons and Wasm matched when downloaded from the public origin. The HTML, Wasm, music and data files advertised revalidation. Both previous scripts remained available. Two old menu music requests lacked a final browser status. Separate 4,096-byte public checks at those offsets (851,968 and 950,272) and at zero returned exact 206 intervals on both routes. The checks did not deliberately induce refusals on the public server.

To roll back, restore the previous two entry points from the pre-switch backup `bw210-20261221-090528/before` and keep assets for both generations available.
