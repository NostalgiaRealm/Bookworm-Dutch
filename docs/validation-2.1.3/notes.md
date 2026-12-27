# Bookworm Dutch 2.1.3

[Play online](https://games.nostalgiarealm.com/bookwormdutch/) · [Classic JavaScript edition](https://games.nostalgiarealm.com/bookwormdutch/classic/) · [Checksums](./SHA256SUMS)

**Fixed:** when a download ended early or the connection broke, loading could stop or ask you to try again. The game now waits and asks again by itself.

The game itself is the same as in 2.1.2. Saved games carry over. If a game is already open, save it and reload the page to pick up the fix.

## Downloads

- Windows x64 ZIP
- Linux x64 AppImage or tar.gz
- macOS 13 or later, Apple silicon or Intel ZIP. Both apps are ad hoc signed and lack notarization.
- Web ZIP containing both editions. Extract the complete ZIP for [independent hosting](../hosting.md).

## Verification

On a local server the first download of every whole start-up data file was cut in half, broken off or refused. The game asked for each again by itself and started. Cut downloads were tested in Chromium, Firefox and WebKit, broken connections in Chromium and Firefox, refusals (429 and 503) in Chromium. Play-throughs and Android were not repeated. Native Windows, the macOS packages and physical phones were not tested for 2.1.3.

See the [release checks](./README.md) and [build instructions](../builds.md). For personal builds, install the documented tools and run `npm ci`, `npm run dist:all` and `npm run verify:release`.
