# Bookworm Dutch 2.1.1

[Play online](https://games.nostalgiarealm.com/bookwormdutch/) · [Classic JavaScript edition](https://games.nostalgiarealm.com/bookwormdutch/classic/) · [Checksums](./SHA256SUMS)

**Voer in** now plays the original button click when you press it with a valid word selected. Releasing the button submits the word and plays the completion sound and rising notes. The fix is included in the recompiled game and the Classic website. Both websites keep their existing saves. Refresh an older tab after saving to hear the fix.

## Downloads

- Windows x64 ZIP
- Linux x64 AppImage or tar.gz
- macOS 13 or later, Apple silicon or Intel ZIP. Both apps are ad hoc signed and lack notarization.
- Web ZIP containing both editions. Extract the complete ZIP for independent hosting.

## Checks

We reproduced the missing click in 2.1.0, then verified the corrected sequence on both sites with mouse and touch input. We compared [recorded Linux audio](./desktop.md) before and after the fix. Gameplay included a level-up, a natural loss, high scores and a saved restart in each edition. Shorter checks covered Action, settings and the tutorial. The desktop packages passed Linux, Wine, native Windows and both Mac architecture checks. Both editions passed the [Android Chrome emulator checks](./android.md). On headless Linux WPE WebKit, changing tracks sometimes produced silent music. The [browser checks](./browser.md) reproduced this on a plain page as well.

See [release verification](./README.md), [recompiled results](../functional-parity.md), [Classic results](../functional-parity-classic.md), [source build instructions](../builds.md) and [independent hosting](../hosting.md). For personal builds, install the documented tools and run `npm ci`, `npm run dist:all` and `npm run verify:release`.
