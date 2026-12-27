# Bookworm Dutch 2.1.3 verification

[Release notes](notes.md) · [SHA-256 checksums](SHA256SUMS) · [Build guide](../builds.md) · [Hosting guide](../hosting.md)

2.1.3 changes the shared download code of both web editions and the desktop apps ([src/download.js](../../src/download.js)). The game rules, artwork, sound and saves are the same as in 2.1.2.

- **For 2.1.3:** the first download of every whole start-up data file was cut in half, broken off or refused by a local server. The game asked for each again by itself and started. Cut downloads were tested in Chromium, Firefox and WebKit, broken connections in Chromium and Firefox, refusals (429 and 503) in Chromium. `node tools/check-short-answers.mjs [chromium|firefox|webkit]` runs the download functions alone and passed in all three. See the [parity report](../functional-parity.md#downloads-that-end-early-26-december-2026).
- **Packages:** 131 unit tests passed. The [archive checks](archives.json) cover the six packages and the same application archive in the five desktop downloads.
- **Start of the desktop packages and the website update:** results in the [parity report](../functional-parity.md#downloads-that-end-early-26-december-2026), added after the release.
- **Not repeated:** play-throughs and Android. The [2.1.2 results](../validation-2.1.2/README.md) apply to the unchanged game.
- **Not tested:** native Windows, the macOS packages beyond their archive and signature checks, physical phones and Safari on Apple hardware.
