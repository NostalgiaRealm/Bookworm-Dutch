# Dutch native save reader · 2.1.0

On 21 December 2026 the Dutch game's 32-bit x86 reader consumed the original fixture and two edited saves produced by [the port's exporter](../src/native-save.js). All three reached the file-close call at the exact end of the stream. The [check](../scripts/validate-native-reader.py) inspected native object memory directly.

| Input | Bytes | Native read calls | Selected | Score | Level | Elapsed / level | Action ticks left |
| --- | ---: | ---: | --- | ---: | ---: | --- | ---: |
| Original Classic fixture | 20,695 | 2,735 | KEDE | 0 | 1 | 6 / 6 s | 1,000 |
| Edited Classic | 20,702 | 2,733 | HET | 4,210 | 2 | 125 / 55 s | 1,000 |
| Edited Action | 20,702 | 2,733 | HET | 4,210 | 2 | 125 / 55 s | 828 |

Both edits restored the three selected tile pointers in order, the normal, green and gold letters, bonus word BOEK, best word WOORD (720), longest word BOEKWORM (500), total and level statistics and a fire buffer of 3.75. Every case checked 52 tile coordinates, all four empty board positions and the board RNG block.

## Browser downloads after a move

On 21 December 2026, [the browser check](../scripts/check-native-download.mjs) used Chromium 145.0.7632.6 to open the two edited saves in each edition. It ran once from the extracted web ZIP on local HTTPS and once on the [live recompiled game](https://games.nostalgiarealm.com/bookwormdutch/) and [live Classic site](https://games.nostalgiarealm.com/bookwormdutch/classic/). All eight cases used new disposable profiles, the regular import file chooser and the game's own download controls.

Before play, each imported profile held the expected mode, clocks and selected normal, green and gold tiles spelling HET. An immediate download matched the input byte for byte. After reloading the page and resuming, submitting HET added 810 points. The player dismissed the hint, saved and exited to the menu, then downloaded the changed save.

| Mode in both editions | Bytes | Native read calls | Words | Score | Level | Elapsed / level | Action ticks left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Classic | 20,676 | 2,727 | 10 | 5,020 | 2 | 127 / 57 s | 1,000 |
| Action | 20,676 | 2,727 | 10 | 5,020 | 2 | 127 / 57 s | 578 |

The Dutch reader consumed every changed file to the last byte. Its restored objects matched the browser save for all 52 letters and tile types, 624 board generator words, mode, score, level, timers, word count, cleared selection, bonus BOEK, best word HET and longest word BOEKWORM. The format omits the generator cursor, so matching these words cannot establish identical future draws. The two hosts and both editions produced identical files for each mode in this run. Timing can change the hashes on a later run.

## Testing the original Windows menus

The [Dutch 1.30 Windows XP trial](validation-2.1.0/original-game.md) separately opened both edited files via **Verder**. HET and BED scored in both modes across a full restart. Both live websites then continued the saves written by the original game.

## Scope

Unicorn executed the [Dutch loader](native-save-format.md) at `0x422330` from its successful file-open branch `0x422453` through the footer decoder, stopping immediately before `fclose` at `0x422eb7`. The harness supplied empty destination objects, an in-memory `fread`, allocation and disposal. It provided the Lex widget shell and skipped the visibility callback. The native virtual reader at `0x442780` loaded the widget's saved fields. This check covers deserialization. It does not launch the game, choose a profile through its UI, or test further play in the original executable.

## Reproduce

From the repository root, with the separately retained `original-game-decompiled/inputs/Bookworm.runtime.dll`, run `python3 scripts/validate-native-reader.py`. The check used Node 24.13.1, Python 3.12.13, Unicorn 2.1.4, Capstone 5.0.7 and pefile 2024.8.26. It verifies both input hashes before testing and prints each stream's SHA-256. The private image is unnecessary for normal builds and gameplay.

For the browser checks, install the project's npm dependencies and Playwright Chromium. Pass the extracted directory containing both `index.html` and `classic/index.html`, or use `--live` for the public URLs. The local HTTPS test uses OpenSSL. Run from a checkout containing the [browser check](../scripts/check-native-download.mjs), added after the release.

```sh
python3 scripts/validate-native-reader.py /path/to/extracted-web-zip
python3 scripts/validate-native-reader.py --live
```

| Input | SHA-256 |
| --- | --- |
| Dutch runtime image | `e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27` |
| [Fixture](../tests/fixtures/native-classic-v3.dat) | `710e9055dc0f237b24d4aa992b603122a030011ec526794ea25c3f85b1c20ef0` |
| Edited Classic | `8542a27f959a1c2a2f2f8f0b570910ca0d715e9f34f51a86518c256875dde9c1` |
| Edited Action | `42873ed01ec7fef591b2a2515b8ab12b02caea477471399de26ace327510d088` |
| Download after HET (Classic) | `5de8f9a096153c932d45876736ca1b8ca10fea37daf842acb93dbdaaa7b9dd05` |
| Download after HET (Action) | `07bd1fcaeace0dc3a364d65d01b8c48c687dcfff757ed2281795af49c9e7c39b` |
