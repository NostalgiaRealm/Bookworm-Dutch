# Bookworm Dutch 2.1.2

[Play online](https://games.nostalgiarealm.com/bookwormdutch/) · [Classic JavaScript edition](https://games.nostalgiarealm.com/bookwormdutch/classic/) · [Checksums](./SHA256SUMS)

Music could fall silent or skip ahead when you left the menu to play a game in WebKit. Both web editions now play music through Web Audio on WebKit. The original tracks, volume settings and saved games carry over. If a game is already open, save it and reload the page to pick up the fix.

## Downloads

- Windows x64 ZIP
- Linux x64 AppImage or tar.gz
- macOS 13 or later, Apple silicon or Intel ZIP. Both apps are ad hoc signed and lack notarization.
- Web ZIP containing both editions. Extract the complete ZIP for [independent hosting](../hosting.md).

## Verification

In WPE WebKit on Linux, seven of ten recorded starts went silent with 2.1.1. All ten retests with 2.1.2 matched the opening of the correct track. The [playback report](../webkit-music.md) covers the menu loop, mode changes, volume control and saved games. These tests did not include Safari on Apple hardware.

See the [release checks](./README.md), [desktop results](./desktop.md), [Android emulator results](./android.md) and [build instructions](../builds.md). For personal builds, install the documented tools and run `npm ci`, `npm run dist:all` and `npm run verify:release`.
