# Bookworm Dutch 2.1.1 verification

This release restores the short click on a valid **Voer in** press in both games. [Release notes](notes.md) · [Publication and independent builds](publication.md) · [Checksums](SHA256SUMS) · [Build guide](../builds.md) · [Hosting guide](../hosting.md)

## Sound

The [original Dutch 1.30 comparison](../validation-2.1.0/original-game.md#submit-sound) identified a click on press and a separate word cue on release. The [Chromium checks](sound.json) used real mouse and portrait touch input in both editions. They recorded starts of decoded samples on a running Web Audio context. Each run selected three ordinary tiles, submitted one valid word, left the board and restored the same score and letters.

| Source | Mouse and touch cases | Click before word cue | Saved boards restored |
| --- | ---: | ---: | ---: |
| 2.1.0 web ZIP | 4 | 0 | 4 |
| 2.1.1 web ZIP | 4 | 4 | 4 |
| Public 2.1.1 websites | 4 | 4 | 4 |

For the new versions the relevant sequence was three `nextselect` cues, one `buttonclick`, one `wordcomplete` and `up1`, `up2`, `up3`. Chomps and landing sounds can interleave with the notes. The [Linux waveform comparison](desktop.md#submit-sound-comparison) separately measured actual audio during the press and after release. The [desktop report](desktop.md) covers the other platforms.

To repeat, use a checkout with the [build dependencies](../builds.md) and Playwright Chromium installed. Extract both combined web ZIPs under `release/qa211/old` and `release/qa211/new` respectively. The last command checks the current public deployments.

```sh
node scripts/check-submit-sound.mjs release/qa211/old --before
node scripts/check-submit-sound.mjs release/qa211/new
node scripts/check-submit-sound.mjs --live
```

## Upgrade from 2.1.0

Exactly 749 of 753 web files were unchanged. Each edition has a new HTML entry and JavaScript bundle. Its graphics, sound files, music and dictionary are unchanged. The recompiled WebAssembly module is also unchanged.

The [local HTTPS rehearsal](staging.json) preceded the [public switch](live.json) on 21 December 2026 at 12:34 UTC. Each passed seven scenarios. For each edition the test reopened a player from 2.1.0, continued an open 2.1.0 tab and started a clean 2.1.1 profile. A seventh player tested automatic and manual Classic import. Old scripts remained available. The switch retained the previous files and replaced the two HTML entries after adding and checking both scripts.

| Live edition | Profile | Classic mode before and after the next word | Classic / Action scores after another restart and move |
| --- | --- | --- | --- |
| Recompiled | Returning | 120 → 240 | 390 / 240 |
| Recompiled | Open tab | 120 → 240 | 390 / 270 |
| Recompiled | Clean | 120 → 240 | 390 / 240 |
| Classic | Returning | 120 → 240 | 390 / 240 |
| Classic | Open tab | 120 → 270 | 420 / 300 |
| Classic | Clean | 120 → 240 | 390 / 240 |

Staging recorded 66 HTTP 304 responses, four partial 206 responses and 90 full 200 responses. The harness checked old and new script digests, exact ranges and fallbacks with changed validators. The [refusal tests](limits.json) ran locally only. Both editions reached the title, scored a word and saved under ordinary conditions, temporary 429/503 refusals and repeated 429 responses followed by manual retry. The combined ZIP needs the Classic test to open the nested route. The test now accepts either the combined ZIP or an independent Classic directory.

```sh
node scripts/check-upgrade.mjs release/qa211/old release/qa211/new
node scripts/check-limits.mjs release/qa211/new
node scripts/check-limits.mjs release/qa211/new --classic
```

## Coverage

- All 120 tests passed. The [archive checks](archives.json) verified six packages and the same application archive on all desktop targets. The recompiled Wasm reproduced byte for byte.
- The [browser checks](browser.md) and [input traces](browser.json) cover representative play and shorter smoke tests for both editions. The [WPE output recordings](webkit-music.json) document a Linux WebKit limitation during music changes. The [Android results](android.md) distinguish emulated touch and speed checks from physical device testing.
- The [native reader](reader.json) accepted the fixture, two edited saves and four exports from the new ZIP. In each edition, both Classic and Action continued from 4,210 to 5,020 points on HET. The [Windows XP menu replay](../validation-2.1.0/original-game.md) remains evidence from the earlier investigation.
- The [recompiled report](../functional-parity.md) and [Classic report](../functional-parity-classic.md) describe scope and differences from the original. These runs sample representative routes and do not exhaust the ranks or random boards.
