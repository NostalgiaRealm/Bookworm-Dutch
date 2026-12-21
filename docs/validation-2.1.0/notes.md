# Bookworm Dutch 2.1.0

[Play online](https://games.nostalgiarealm.com/bookwormdutch/) · [Classic JavaScript edition](https://games.nostalgiarealm.com/bookwormdutch/classic/) · [Package checksums](./SHA256SUMS)

## Changes for players

- Closing an older tab now detects a newer save. If the game cannot read your library or board, you can back it up before choosing whether to reset it.
- Both websites group graphics, dictionary data and sound effects into fewer requests. Temporary refusals now trigger a Dutch status message, automatic retries and a manual retry if needed. Delayed downloads no longer replay a backlog of tile clicks.
- Touch controls handle taps after a drag, text fits the portrait buttons, and the Options and Shuffle targets are separate. The recompiled game uses the original score label position for pointer submissions.
- Windows now chooses compatible display settings under Wine. Linux has an AppImage and tar archive. macOS 13 or later has separate Apple silicon and Intel ZIPs. These are ad-hoc signed, without notarization. Download the combined web ZIP for independent hosting.

## Compatibility and checks

This release is the Dutch Zylom edition. Both websites keep separate saves and support one-time transfer. The browser needs a gesture to start sound and request fullscreen. Desktop builds start fullscreen. Portable backups, recovery controls and the phone layout are additions. Future random draws can differ after a native import. The discontinued online scoreboard remains excluded.

We played Classic mode in both editions through level-up, a natural loss and high-score entry. Shorter checks covered Action, the tutorial, settings and restarting. We tested in Chromium, Firefox, WebKit and Android Chrome on an emulator. Linux and three fresh Wine 11.23 prefixes passed offline launches and save restoration. The exact ZIPs also passed fullscreen, scoring, exit and save restoration on native Windows and both Mac architectures. The original Dutch x86 loader read edited saves in both modes. The old installation was unavailable for a native menu replay. The checks do not cover every rank, random outcome or physical device.

See the [recompiled results](../functional-parity.md), [Classic results](../functional-parity-classic.md), [Android checks](./android.md), [desktop checks](./desktop.md), [source build instructions](../builds.md), [independent hosting guide](../hosting.md) and [release evidence](./README.md). To rebuild the packages, install the documented tools and run `npm ci`, `npm run dist:all` and `npm run verify:release`.
