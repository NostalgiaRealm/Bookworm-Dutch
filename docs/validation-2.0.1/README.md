# Bookworm Dutch 2.0.1 release checks

The [checksum manifest](SHA256SUMS) covers the four downloads. Run `sha256sum --check SHA256SUMS` in the folder containing the manifest and packages.

All 101 automated tests passed, including [five Classic transfer tests](../../tests/classic-import.test.js). The WebAssembly module reproduced byte for byte. The web ZIP matched all 377 files in the production web build. The Windows ZIP and Linux tar archive each matched all 72 files in the corresponding unpacked build. Both ZIPs passed CRC checks. The two desktop builds and the AppImage contained identical `app.asar` archives with the 2.0.1 metadata and the same game files as the website.

## Save transfer

The extracted web ZIP and the earlier JavaScript site ran side by side on one local HTTP origin, using isolated Chromium sessions. The new game automatically picked up both modes. The tests compared the active player, board, score, game ID and random state. Classic mode resumed at 360 points and reached 570. Action resumed at 180 and reached 540.

After the JavaScript game reached 810 points independently, cancelling its import left the other save intact. Confirming the import created a second player with 810 points and preserved the first player's 570 points. The imported game resumed after reload. Deleting the last test player and reloading kept the library empty and left the JavaScript version's save untouched.

## Desktop packages

The Linux upgrade test used the extracted 1.0.1 and 2.0.1 tar archives with one isolated data directory. Both games resumed with the original IDs, scores and 52 letters. Classic progressed from 240 to 760 points and Action from 400 to 950. Both updated games survived another restart. The AppImage also passed the desktop diagnostic using its built-in extraction mode.

The Windows ZIP passed the same diagnostic in an isolated Wine 11.15 prefix with the [compatibility switches](../windows-validation.md). Checks included save and reload, a portable backup import preserving existing players, a byte-for-byte round trip of the 20,695-byte native save, registry interchange, level completion and game over. Native Windows was not tested.
