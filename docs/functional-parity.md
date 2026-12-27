# Recompiled Bookworm Dutch 2.1.3

This report covers the Dutch Zylom game running translated x86 gameplay in WebAssembly. The JavaScript [Classic website has its own results](functional-parity-classic.md). Classic **mode** below means the turn-based game. The verification target was one complete game, shorter Action and tutorial checks and the shared platform functions. Every rank, random outcome and animation frame were outside that scope.

## 2.1.2 WebKit music fix

On the recompiled game, start Classic mode from the menu in WPE WebKit. The original board track should start at the beginning. In 2.1.1 the output went silent in five of five recorded starts. The playback position could jump ahead despite a successful start. The shared player now decodes music through Web Audio on WebKit. All five retests in this edition matched the opening of the correct track.

The [WebKit tests](webkit-music.md) also checked volume, the return to menu music, Action mode and a restored Classic board. The focused run continued from 120 to 270 points after reload.

The [2.1.2 web ZIP and public music checks](validation-2.1.2/music.json) verified the Classic track, mute and restore, menu, Action music and resumed play. The [staged upgrade](validation-2.1.2/staging.json) and [public upgrade](validation-2.1.2/live.json) from 2.1.1 passed. After restarting and playing one more word in each mode, public Classic / Action scores were 420 / 270 for the returning player and 390 / 270 for the old tab. The [release report](validation-2.1.2/README.md) includes clean starts, Classic import and the separate platform checks.

## 2.1.1 submit sound and upgrade

Select three normal tiles that form a word, then press and release **Voer in**. The [original Dutch button](validation-2.1.0/original-game.md#submit-sound) clicked on press. The 2.1.0 control omitted that click. In 2.1.1 the enabled button clicks once on press, then submits on release. The [Chromium sound checks](validation-2.1.1/sound.json) reproduced the missing click in 2.1.0 and confirmed the sequence with a mouse and portrait touch in this edition, both in the ZIP and live. Each restored the letters and score after reopening.

The recompiled edition passed the [staged](validation-2.1.1/staging.json) and [live](validation-2.1.1/live.json) upgrades. After restart and another word, live Classic / Action scores were 390 / 240 for the returning player and 390 / 270 for the old tab. Fresh play and Classic import passed too. See the [2.1.1 test report](validation-2.1.1/README.md) for refusal recovery, game routes, Android and save transfers.

In 2.1.1, WPE WebKit intermittently reported a jump in the position of Classic mode music with a period of silence. The [browser report](validation-2.1.1/browser.md) records the control and limits on interpreting that observation.

## 2.1.0 web ZIP retest

The [final browser runs](validation-2.1.0/final-browser.json) used the same exported files as the website candidate. A new Chromium player submitted QUAKER, CREME and REISGIDS, progressed through level-up and a natural loss at 7,220 points, entered the score table, tried again and played Action. Another scored word after relaunch brought the replacement Classic board to 270 points. A separate touch run scored 7,300 before losing, then reached 240 on its restored board. Both runs exercised bonus words, gems, fire and shuffling. The highest sampled JS heap was 84.6 MiB in the mouse run and 79.8 MiB with touch. Chrome, Firefox and WebKit passed the shorter route. The release also ran at the root of a separate HTTPS origin.

The [phone results](validation-2.1.0/android.md) cover the change to native-resolution rendering on small landscape touch screens. The [desktop results](validation-2.1.0/desktop.md) include native Windows and both Mac architectures.

## Player checks on the first 2.1.0 candidate

The [input driver](../scripts/play-player.mjs) reads the exposed state and searches a local copy for legal paths. It sends genuine pointer presses, movement and releases, including wrong words. It uses no injected boards, saves or accelerated clock for the playthrough. The solver can restart through the menu to look for Qu. Diagnostics using fixtures are separate.

| Check | Expected and observed result |
| --- | --- |
| New profile and settings | The first game showed the tutorial. The checkbox persisted. Help reopened, hints changed, music advanced and decoded effects reached the audio destination. |
| Desktop Chromium 145 | A fresh game included DRIELEDIGE, RIJPTE and KIEKT. The player reached the next level, used the bonus and a gem, shuffled, allowed a fire tile to reach the bottom, scored 7,860 and entered the local table. A new game started after the loss. |
| Chromium touch simulation | Rotated during play. QUO and CAFE were accepted via letters on the board. The Dutch profile name included accents. A wrong word produced dictionary feedback. Dragging back removed only later letters. The game reached level-up and a natural loss at 6,640, followed by scores, retry, Action and relaunch. |
| Short browser runs | Chromium, installed Chrome, Playwright Firefox 146.0.1 and WebKit 26.0 exercised the tutorial, fullscreen where supported, resize, an invalid path, submission, switching modes, three Action words and profile restoration. The runner compared both boards, settings and scores after a normal browser restart. |
| Canvas and audio | The final score sheet and book were captured during play. Timing checks cover Lex motion, feeding, spinning, fire, bounce, frozen clocks and end-of-game counters. See [animation evidence](animation-evidence.md) and [UI and sounds](ui-parity.md). The reference here is the retained Dutch code and art. Exact simultaneous visual and sound replay against the installation was not performed. |
| Native save files | [The Dutch x86 loader](native-reader-210.md) read the original fixture and edited exports in both modes. The [browser checks](native-reader-210.md#browser-downloads-after-a-move) on the packaged and live recompiled game restored HET, scored it and exported the 5,020-point board for the same reader. |
| Return from Windows XP | The [Dutch Zylom 1.30 trial](validation-2.1.0/original-game.md) resumed both edited boards through **Verder** and reached 5,260 points after a restart. The live recompiled site imported both saves and returned byte-identical copies. After further play and reload it retained 5,590 points in Classic and 5,620 in Action. |

## Fixed defects and retests

- **Stale saves.** Open two windows, advance in one and close the older window. In 2.0.1, the older library could replace the newer progress, even from the title. The corrected build compares the last observed storage contents before writing and reports a conflict. After closing the stale window the other player's board, settings and progress survived reopening. The original Windows game had no browser-tab workflow. Already open older clients acquire this protection on reload. Web Storage has no atomic cross-tab compare-and-set.
- **Unreadable data.** With invalid JSON or a damaged board, the old site replaced progress with an empty library or new game. Recovery now preserves the original bytes, allows a backup, and requires explicit confirmation to reset or start over. The regression downloaded the exact bytes and resumed a replacement game. Tests use disposable profiles. They do not damage a real save.
- **Touch after dragging.** A completed tap sometimes produced pointerdown and pointerup without a click. Wissen or Voer in did nothing. Board buttons now accept a primary touch released inside the control and suppress its duplicate click. The desktop mouse and keyboard retain their original paths. The portrait label now fits its button without squeezing. The rotated real-input run verified clearing, invalid submission and valid play after dragging. [Tap regression](../tests/tap.test.js)
- **Shared hosting.** A first refused download previously blocked startup, and failed effects could stay silent until reload. The queue checks the downloaded bytes, retries together and releases the queue for a manual retry. On loopback, the first playable screen went from 188 to 6 requests. The limited run exercised 429, 503, Retry-After seconds and dates, ordinary backoff and deferred audio. After seven consecutive refusals the Dutch retry control restored startup. Each case reached input, a scored word and a saved board. The server compared successful bodies with the release files. No public host was deliberately throttled.
- **Windows under Wine.** The previous Windows ZIP stayed black on the isolated Wine 11.23 desktop for 30 seconds. A compatibility trial restored the title, input, sound and the saved board. The application now selects the compatible protocol and compositing switches automatically on Wine. Native Windows keeps its normal settings. See [the package report](validation-2.1.0/README.md).
- **Audio delayed by a busy host.** While the effects file was pending, a sequence of clicks could play all at once and muting then unmuting could revive an earlier click. The [audio regression](../tests/audio.test.js) reproduced both failures. The shared player now drops cues at least one note interval (100 ms) late, cancels pending effects on mute and keeps intentional delays. A second run played only the recent click, plus later cues at their scheduled times.
- **Landscape touch controls.** In Android Chrome, the bottom edge of Options and top of the Lex shuffle target shared one logical pixel. Shuffle now starts below Options. The [Android retest](validation-2.1.0/android.md) checks hit areas, invalid words, dragging, rotation, fullscreen and scoring after rotation. The original desktop game had no phone layout.

## Website upgrade

Staged 2.0.1 → 2.1.0 over loopback HTTPS on one origin, using a local test certificate trusted only for this process. Three persistent Chromium profiles per edition covered a clean start, a returning player with the browser closed and a previous tab continuing without reload. The old tab loaded new audio in Action. Both saved modes reopened and accepted more words. The previous and updated editions have no service worker or ranged gameplay archive. The older audio element makes range requests. The new player fetches verified whole tracks once per session and reuses them.

| Recompiled scenario | Classic score before and after the next word | New Action score | Reopen |
| --- | --- | --- | --- |
| Returning | 150 → 270 | 150 | Passed |
| Old tab | 120 → 240 | 150 | Passed |
| Clean | 120 → 240 | 120 | Passed |

The rehearsal retained the old assets and compared hashes for matching data. The local server recorded 36 successful revalidations across the two editions. A stable validator yielded a 4,096-byte 206 response for the requested interval. Changing the validator on the same 2,000,079-byte Action track produced an intact 200, then an exact 206 with the new validator. Changing the actual HTML bytes forced a full 200. Neither partial content nor old code was interpreted as the new version. [Network evidence](validation-2.1.0/staging.json) and [live checks](validation-2.1.0/README.md) are separate.

The [public switch](validation-2.1.0/README.md#public-switch) passed the same three profile scenarios with the live files. See [public browser transfers](validation-2.1.0/live.json).

## Intentional differences and scope

The renderer uses Canvas and a browser clock, with a portrait layout and larger controls on phones. Browser audio and fullscreen depend on a gesture. Desktop is fullscreen by default. Local profiles replace registry access. Portable backups, explicit import, independent web libraries and recovery are additions. Online scoring, the original updater, registration and trial UI are intentionally absent. [Rules and known limits](parity.md) cover the missing process-global random state in original saves, effects, native timings and instructions with no known automatic trigger. Physical iOS and Safari were outside this test. No global parity percentage is inferred.

## Reproduce

From the [build instructions](builds.md), install Playwright's browser binaries and OS libraries. Create `release/qa210/new/` from the web ZIP. Put the previous 2.0.1 ZIP contents in `release/qa210/old/` and reproduce the old Classic site under `old/classic/` as described in [hosting](hosting.md). Use a new directory for every profile. For the input runs start `node scripts/preview-qa.mjs release/qa210/new` and substitute the printed URL for `$URL` below.

```sh
npm test
npm run check:recomp
node scripts/check-save-safety.mjs release/qa210/old --baseline
node scripts/check-save-safety.mjs dist
node scripts/check-limits.mjs release/qa210/old --baseline
node scripts/check-limits.mjs dist
node scripts/check-upgrade.mjs release/qa210/old release/qa210/new
node scripts/play-route.mjs --url "$URL" --seek-qu 18
node scripts/play-route.mjs --url "$URL" --touch --seek-qu 18
node scripts/play-route.mjs --url "$URL" --browser firefox --smoke
node scripts/play-route.mjs --url "$URL" --browser webkit --smoke
node scripts/play-route.mjs --url "$URL" --channel chrome --smoke
```

The random boards, words and totals vary. The script asserts game state and progression, not a particular score. The Fedora host used the Playwright WebKit WPE binary with locally supplied compatible Debian libraries. Set `BOOKWORM_WEBKIT` only when a wrapper for that runtime is necessary.

## Downloads that end early (26 December 2026)

- Symptom: A download that ended early (a 200 or 206 with too few bytes, or a broken connection) was not asked for again by itself. The port stopped with an error, asked the player or used the short data. Servers that limit requests cause this: Chromium joins a cached piece with a refused one and reports no error.
- Correction: Too few bytes now count as a refusal: all downloads wait 1, 2, 4, 8, 16 and 30 seconds (or as long as Retry-After asks) and the file is asked for again, past the browser's cache. The player is asked only after the last attempt.
- Check: `node tools/check-short-answers.mjs [chromium|firefox|webkit]` runs the port's own download functions against a local server that cuts the first one or three answers. Passed in Playwright Chromium, Firefox and WebKit.
- In the game: `scripts/check-limits.mjs` passed. With the WebAssembly file cut in half the game still started, played a word and saved. `tests/download.test.js` has a case for it.
- Second round, start-up files: The start-up files have sizes and hashes, so the game needed no change. The first round had broken ten music tests, because their stand-in answer had no headers. The stand-in is corrected and all 131 tests pass. Check: the first answer of every whole data file was cut half-way without a length, or refused with 429 or 503 (Chromium), or the connection was broken (Chromium and Firefox). The port asked for each again by itself and started. Cut answers were tested in Playwright Chromium, Firefox and WebKit. Tested on a new build. Local server. Desktop, Android and an update from the released version were not tested.
- Released in [2.1.3](validation-2.1.3/README.md).
- After the release: the Linux tar.gz and AppImage started, saved and reopened. The Windows ZIP under Wine did too on the second try. The first try failed at the restart, because the title screen was still showing when the test took its picture; the saved board was intact and the cause was not proven. The website update from 2.1.2 kept players, boards and open tabs in both editions, on a local server and live. Details: [publication record](validation-2.1.3/publication.md).
