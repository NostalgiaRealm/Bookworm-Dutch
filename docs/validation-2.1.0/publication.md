# Bookworm Dutch 2.1.0 publication

Published on 21 December 2026 on [GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.1.0) and [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.1.0). Both repositories resolve the annotated tag `v2.1.0` to `abc2f3749aa46fc1e92df0c7f675446a4cb08d9f`. The tag object is `cf3165f2ed13fb64b5283b8eeae1925aa6df7853`. The [release notes](notes.md) describe the Dutch edition, player-visible changes and limits.

## Source and downloads

The public GitHub and GitLab tag checkouts had identical SHA-256 inventories. For each host a separate download of the generated source tarball matched all 641 tracked files, including the reviewed research export. Running `node scripts/verify-inputs.mjs` on each extracted archive checked 371 runtime inputs, four Classic sources and 14 reviewed research outputs. No originals from the private installation were required to regenerate the web and desktop builds. Reproducing the historical native reader experiment separately requires the retained input image.

The [checksums](SHA256SUMS) cover Windows x64, Linux x64 in two formats, macOS for arm64 and x64 and the combined web ZIP. See the [build instructions](../builds.md), [native launches](desktop.md), [real-input browser reports](final-browser.json) and [Android measurements](android.md).

## Website

[Bookworm Dutch](https://games.nostalgiarealm.com/bookwormdutch/) and [Classic](https://games.nostalgiarealm.com/bookwormdutch/classic/) were switched after a [same-origin rehearsal](staging.json). Both previous HTML entry points and their assets were preserved in `bw210-20261221-090528/before` on the host. All 753 files matched the deployment. The [live results](README.md#public-switch) include both closed and running older browsers, a fresh start and Classic import. The existing [Ready to Play](https://www.nostalgiarealm.com/ready-to-play/) links reach the two verified addresses.
