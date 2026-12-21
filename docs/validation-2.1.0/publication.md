# Bookworm Dutch 2.1.0 publication

Published on 21 December 2026 on [GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.1.0) and [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.1.0). Both repositories resolve the annotated tag `v2.1.0` to `abc2f3749aa46fc1e92df0c7f675446a4cb08d9f`. The tag object is `cf3165f2ed13fb64b5283b8eeae1925aa6df7853`. The [release notes](notes.md) describe the Dutch edition, player-visible changes and limits.

## Source and downloads

The public GitHub and GitLab tag checkouts had identical SHA-256 inventories. For each host a separate download of the generated source tarball matched all 641 tracked files, including the reviewed research export. Running `node scripts/verify-inputs.mjs` on each extracted archive checked 371 runtime inputs, four Classic sources and 14 reviewed research outputs. No originals from the private installation were required to regenerate the web and desktop builds. Reproducing the historical native reader experiment separately requires the retained input image.

The [checksums](SHA256SUMS) cover Windows x64, Linux x64 in two formats, macOS for arm64 and x64 and the combined web ZIP. See the [build instructions](../builds.md), [native launches](desktop.md), [real-input browser reports](final-browser.json) and [Android measurements](android.md).

## Website

[Bookworm Dutch](https://games.nostalgiarealm.com/bookwormdutch/) and [Classic](https://games.nostalgiarealm.com/bookwormdutch/classic/) were switched after a [same-origin rehearsal](staging.json). Both previous HTML entry points and their assets were preserved in `bw210-20261221-090528/before` on the host. All 753 files matched the deployment. The [live results](README.md#public-switch) include both closed and running older browsers, a fresh start and Classic import.

The [Ready to Play](https://www.nostalgiarealm.com/ready-to-play/) card on WordPress now lists version 2.1.0 for Windows, Linux and macOS. We verified the screenshot and checked that **Play** opens the recompiled game and **Classic** opens the JavaScript edition.

## Verification after publication

Both services returned 2.1.0 as their latest public release. The six packages and SHA256SUMS were downloaded without signing in from each release. All 14 downloads matched the local sizes and SHA-256 digests. The [download log](downloads.json) includes the URLs and digests. The release notes matched on each service after accounting for host-specific source links.

Each fresh public clone was outside the development checkout. Both used the tagged lockfile, the same compiler and regular dependency caches. Commands ran from each clone's root with the documented toolchain in place.

```sh
npm ci --no-fund --no-audit --prefer-offline
node scripts/verify-inputs.mjs
npm run check:recomp
npm test
npm run dist:all
npm run verify:release
```

All 119 tests passed on each clone. Both recreated all six packages. The two web trees matched the release file for file. All four desktop targets contained the same application archive as the release, SHA-256 `af89b2c5b6be8d8d1408392b2a3276be05f98b2717fb138e36efaaf6da17b3fe`. The verification covers the installed contents. Rebuilding can change ZIP timestamps, packaging metadata and signatures.

Each newly built web ZIP was extracted and served over a separate local HTTPS origin. A fresh persistent Chromium profile per edition played a word, closed, reopened the same board and scored another word. The test required advancing unmuted music, a decoded effect playing on a running audio context, no script errors and no external HTTP dependencies.

| Source | Edition | First score | After browser restart |
| --- | --- | --- | --- |
| GitHub | Recompiled | NEE, 120 | TEE, 270 |
| GitHub | Classic site | ENE, 120 | NEE, 240 |
| GitLab | Recompiled | ARE, 150 | IAT, 300 |
| GitLab | Classic site | OEI, 120 | ENE, 240 |

## Native save downloads

[Eight additional checks](../native-reader-210.md#browser-downloads-after-a-move) exercised Classic and Action modes in each edition on both the extracted ZIP and the public site. Every unchanged download matched its edited input. After submitting HET, all eight downloads restored 5,020 points and the expected 52 tiles in the original Dutch x86 reader.

On 21 December we also [played both edited saves in the Dutch Zylom 1.30 trial](original-game.md) on an isolated Windows XP system. Both public websites then imported the saves written by the trial, accepted another word in each mode and retained the new scores after reload.
