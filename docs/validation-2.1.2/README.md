# Bookworm Dutch 2.1.2 verification

[Release notes](notes.md) · [Public downloads and independent builds](publication.md) · [SHA-256 checksums](SHA256SUMS) · [Build guide](../builds.md) · [Hosting guide](../hosting.md)

## Music and effects

On Linux WPE WebKit, changing from menu music to the board sometimes produced silence in 2.1.1. The [recorded output comparison](../webkit-music.md) found seven silent endings across ten starts. After the fix, all ten openings matched the correct track. The release ZIP matched the tested export in all 753 files. The music files themselves stayed byte-identical.

The [WebKit retests](music.json) sampled audio after the music volume control in both editions, first from the release ZIP and then from the live pages. Each run checked Classic mode, mute and restore, the menu, Action and a saved Classic board. The checks required one active song, a nonzero signal, the expected duration and loop setting, silence at zero volume and the same song continuing after unmute. The [submit sound checks](sound.json) verified the original button click, completion sound, rising notes and restored score with both mouse and portrait touch.

## Moving from 2.1.1

The [HTTPS rehearsal](staging.json) and [live deployment](live.json) each passed seven scenarios. In each edition we reopened a 2.1.1 player, kept another old tab open during the switch and started a clean player. The test checked the served script hashes, settings, high scores, music, effects and restoration of both boards. The seventh case checked automatic and manual import from Classic and confirmed the original library was unchanged.

The table gives the scores after restarting and submitting another word in each mode, in Classic / Action order.

| Edition | Profile | Staging | Public site |
| --- | --- | ---: | ---: |
| Recompiled | Returning | 420 / 270 | 420 / 270 |
| Recompiled | Open tab | 390 / 240 | 390 / 270 |
| Recompiled | Clean | 390 / 270 | 420 / 270 |
| Classic JavaScript | Returning | 450 / 240 | 420 / 270 |
| Classic JavaScript | Open tab | 420 / 270 | 420 / 300 |
| Classic JavaScript | Clean | 360 / 240 | 360 / 240 |

The rehearsal recorded 90 full responses, four partial responses and 66 cache revalidations. It checked byte ranges and the full response when a validator changed. The [download recovery tests](limits.json) simulated temporary HTTP 429 and 503 responses and persistent refusal followed by a manual retry on local servers only.

The first rehearsal only observed music played by media elements. Headless Chromium identified itself as `HeadlessChrome` and took the Web Audio path in 2.1.2, so that check timed out. The [shared audio check](../../scripts/qa-audio.mjs) now samples music and effects separately and also observes media playback. The full rehearsal was repeated. [Windowed Chromium](chromium.json) also passed the short game route in both editions using the media path, including a restart. During a Classic download check a dialog intercepted the save button. The test now acknowledges a visible tile hint before saving. The repeated check passed with the same game files.

## Other checks

- The [browser results](../webkit-music.json) include two level-ups, game over, high scores, retry, Action and resume for each edition in Chromium. Firefox and WPE WebKit ran shorter routes. [JavaScript heap samples](heap.json) cover the complete Chromium games including game over and restart. The highest samples were 76.8 MiB in the recompiled edition and 48.6 MiB in Classic, against a 4 GiB limit. These figures exclude audio buffers and other memory outside the JavaScript heap.
- The [Android Chrome emulator](android.md) exercised both web editions. No physical iPhone or Safari on Apple hardware was tested.
- All 130 unit tests passed. The [archive checks](archives.json) verified six packages and the same application archive in the five desktop downloads. See [desktop results](desktop.md) for launch and restart coverage.

## Repeating the browser checks

Install the [build requirements](../builds.md) and Playwright browsers. Extract the combined 2.1.1 and 2.1.2 web ZIPs under `release/qa212/old` and `release/qa212/new`. Run the following from the repository root.

```sh
node scripts/check-upgrade.mjs release/qa212/old release/qa212/new
node scripts/check-webkit-music.mjs release/qa212/new --intro
node scripts/check-submit-sound.mjs release/qa212/new
node scripts/check-limits.mjs release/qa212/new
node scripts/check-limits.mjs release/qa212/new --classic
```

The [music test](../../scripts/check-webkit-music.mjs) and [submit test](../../scripts/check-submit-sound.mjs) also accept `--live` in place of the extracted directory for the current public game pages. The upgrade command above only switches between local copies.
