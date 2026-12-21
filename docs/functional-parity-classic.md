# Bookworm Dutch 2.1.2 · Classic JavaScript website

This report covers `/bookwormdutch/classic/`. The site runs the [preserved JavaScript engine](../classic-src/engine.js) with shared display, audio, download and save fixes. It has both Classic (turn-based) and Action modes. The [recompiled edition](functional-parity.md) has its own results. See [Classic provenance](hosting.md#classic-provenance) for the original source revision and build process.

## 2.1.2 WebKit music fix

On the Classic JavaScript edition, start Classic mode from the menu in WPE WebKit. The original board track should start at the beginning. In 2.1.1 the output went silent in two of five recorded starts. The playback position could jump ahead despite a successful start. The shared player now decodes music through Web Audio on WebKit. All five retests in this edition matched the opening of the correct track.

The [WebKit tests](webkit-music.md) also checked volume, the return to menu music, Action mode and a restored Classic board. The focused run continued from 120 to 270 points after reload.

The [2.1.2 web ZIP and public music checks](validation-2.1.2/music.json) verified the Classic track, mute and restore, menu, Action music and resumed play. The [staged upgrade](validation-2.1.2/staging.json) and [public upgrade](validation-2.1.2/live.json) from 2.1.1 passed. After restarting and playing one more word in each mode, public Classic / Action scores were 420 / 270 for the returning player and 420 / 300 for the old tab. The [release report](validation-2.1.2/README.md) includes clean starts, Classic import and the separate platform checks.

## 2.1.1 submit sound and upgrade

Select three normal tiles that form a word, then press and release **Voer in**. The [original Dutch button](validation-2.1.0/original-game.md#submit-sound) clicked on press. The 2.1.0 control omitted that click. In 2.1.1 the enabled button clicks once on press, then submits on release. The [Chromium sound checks](validation-2.1.1/sound.json) reproduced the missing click in 2.1.0 and confirmed the sequence with a mouse and portrait touch in this edition, both in the ZIP and live. Each restored the letters and score after reopening.

The JavaScript edition passed the [staged](validation-2.1.1/staging.json) and [live](validation-2.1.1/live.json) upgrades. After restart and another word, live Classic / Action scores were 390 / 240 for the returning player and 420 / 300 for the old tab. Fresh play and Classic import passed too. See the [2.1.1 test report](validation-2.1.1/README.md) for refusal recovery, game routes, Android and save transfers.

## 2.1.0 web ZIP retest

The [final browser runs](validation-2.1.0/final-browser.json) reached level-up and a natural loss at 7,860 points with a new Classic player. QUILT, SKIEN and MATRIXEN were among the scored words. Qu, bonuses, gem use, fire, shuffle, score entry, retry and Action were exercised. An additional word after a browser restart brought the replacement board to 270 points. Chromium's highest sampled JS heap was 56.6 MiB. The shorter touch run reached 240 on its resumed board. Firefox, WebKit and the /classic/ route at a separate HTTPS root also passed. See the [phone results](validation-2.1.0/android.md) for the emulator run and the landscape rendering change.

## Native save transfers

The [native file checks](native-reader-210.md#browser-downloads-after-a-move) passed in both modes on the packaged and public Classic site. The edited saves survived an unchanged download, resumed after reload and scored 810 points for HET. The Dutch x86 reader restored both changed boards from the new downloads.

The [Dutch Zylom 1.30 trial on Windows XP](validation-2.1.0/original-game.md) resumed both edited boards through **Verder** and reached 5,260 points after a restart. The live Classic site imported both trial saves and returned byte-identical copies. Playing JOU in Classic mode raised the score to 5,590. OCH in Action raised it to 5,620. Both scores survived a reload.

## Player checks on the first 2.1.0 candidate

The [input driver](../scripts/play-player.mjs) searched a copy of the board for words and played through the controls. It could start new games through the menu to find Qu. The game used its own boards and clock throughout. The [browser results](validation-2.1.0/browser.json) include four Classic runs, each with a fresh profile and a browser restart.

| Check | Expected and observed result |
| --- | --- |
| New profile and settings | The first game showed the tutorial. Help reopened it. The accented player name, tutorial checkbox, disabled hints and changed sound level survived restart. Switching out of fullscreen, back in and out again preserved the board. |
| Desktop Chromium 145 | Backtracking over three letters kept the first two. TMR produced Dutch dictionary feedback without changing the board. A Qu tile and an O made QUO for 480 points. KREUKELIGE earned 2,300. DELG used a sapphire and brought up the next level at 3,880. WAM used gold and POT earned a 1,000-point bonus. |
| Loss, retry and scores | After a shuffle and fire, play ended at 6,490. The four local score lists appeared and the Classic score persisted. A new game scored 120. Three Action words scored 390. After restart both boards matched and ENE advanced the resumed Classic score to 240. |
| Chromium touch simulation | Rotated from 390 × 844 to 844 × 390 and back. All 52 tile targets stayed inside the viewport without overlapping. Dragging back, clearing and rejecting PKG worked in both orientations. NEE scored 120. Action reached 420. After restart ERE advanced Classic to 270. |
| Firefox 146.0.1 and WebKit 26.0 | Both passed the short route through tutorial, settings, fullscreen, resize, an invalid selection, a valid word, three Action words, exit, relaunch and another Classic word. |
| Audio and memory | In each browser session Web Audio produced a nonzero signal and unmuted music advanced. The highest sampled JavaScript heap use on the Chromium mouse run was 56.9 MiB against a 4,096 MiB limit. Samples exclude other process memory and can miss brief peaks. |

## Fixed defects and retests

- **Stale tabs.** Leave a title tab open, start a game in a second tab, then close the first. The old site could overwrite newer progress. The updated site checks the last observed storage contents before writing. The saved board survived closing the older tab. In a separate settings conflict the older tab offered a backup and reloaded the current game without undoing the change. Old tabs need a reload to acquire this protection. Browser storage cannot guarantee atomic writes across tabs.
- **Damaged saves.** Attempt to resume a board with no tiles or open a library containing truncated JSON. The old site could silently replace progress. In the [save regression](../scripts/check-save-safety.mjs), cancelling replacement left the damaged board intact. Explicit replacement created a 52-tile board that resumed after reload. The unreadable library downloaded byte for byte and reset only after confirmation. These cases used disposable fixtures.
- **Touch after dragging.** A tap could end without a browser click in the shared board controls. The [shared fix](../tests/tap.test.js) accepts an in-bounds primary touch release once. The original failure was observed in the recompiled edition. Classic passed the rotation and submission checks above with the fix.
- **Limited hosting.** A simulated 429 blocked the old title screen. Bundling reduced requests to the playable title from 187 to 5 and from 3 to 1 during the ordinary menu-to-board check. A local run recovered from four 429 responses and one 503 across startup, deferred effects and music. It exercised backoff, Retry-After seconds and a date. After seven consecutive refusals, lifting the limit and choosing **Opnieuw proberen** restored startup. All three new runs saved a scored word and matched eight successful response bodies against the build. Only loopback was throttled.
- **Audio delayed by a busy host.** While the effects file was pending, a sequence of clicks could play all at once and muting then unmuting could revive an earlier click. The [audio regression](../tests/audio.test.js) reproduced both failures. The shared player now drops cues at least one note interval (100 ms) late, cancels pending effects on mute and keeps intentional delays. A second run played only the recent click, plus later cues at their scheduled times.
- **Landscape touch controls.** In Android Chrome, the bottom edge of Options and top of the Lex shuffle target shared one logical pixel. Shuffle now starts below Options. The [Android retest](validation-2.1.0/android.md) checks hit areas, invalid words, dragging, rotation, fullscreen and scoring after rotation. The original desktop game had no phone layout.

## Website upgrade

The [HTTPS staging check](validation-2.1.0/staging.json) kept the same origin and Classic URL while replacing the previous isolated website with 2.1.0. Three persistent Chromium profiles tested a closed browser, a tab that kept playing without reload and a clean start. Each case verified sound, settings, the score table and both saved boards. The final column shows the scores after a further word in each mode on restart.

| Classic website scenario | Classic before and after the next word | New Action score | After restart, Classic / Action |
| --- | --- | --- | --- |
| Returning | 120 → 240 | 150 | 360 / 300 |
| Old tab | 120 → 270 | 120 | 420 / 240 |
| Clean | 120 → 270 | 120 | 420 / 240 |

A separate disposable player scored 120 on the Classic site. The recompiled site automatically copied the saved score into an empty library and resumed the game. Playing a word and then explicitly importing Classic created a second player in the destination. The source library under `bookworm-nl-classic-v1` remained unchanged throughout. The recompiled site uses `bookworm-nl-v1`. Both sites must share an origin for this transfer.

In the other direction, Classic can copy the main library only when the Classic key has never existed. The [storage test](../tests/save-safety.test.js) covers this one-time copy and checks that deleting the final Classic player leaves the library empty. Later play in either edition stays separate.

The [public switch](validation-2.1.0/README.md#public-switch) passed the same three profile scenarios with the live files. See [public browser transfers](validation-2.1.0/live.json).

## Intentional differences and scope

The original Windows game used native input, graphics and registry data. Classic uses JavaScript rules, Canvas, a portrait layout, local browser profiles and portable backups. Fullscreen and sound depend on browser gestures. Registration, trial restrictions, updates and the retired online score service are omitted. The [input evidence](selection-evidence.md) and [UI comparison](ui-parity.md) describe the reference behavior. This run covered one complete Classic game and shorter Action checks. It did not establish exact random sequences, frame-by-frame animation or voice timing against the original. Desktop WebKit and simulated touch do not establish physical iOS behavior.

## Reproduce

Follow the [build instructions](builds.md) and [shared test setup](functional-parity.md#reproduce). Put the earlier isolated Classic export under `release/qa210/old/classic/`. Extract the combined 2.1.0 ZIP into `release/qa210/new/`. Use the printed preview URL, including its trailing slash, as `$URL`. Run the following in a second terminal. The upgrade command covers both editions and the import. Use loopback only for refusal tests.

```sh
node scripts/check-save-safety.mjs release/qa210/old/classic --classic --baseline
node scripts/check-save-safety.mjs release/qa210/new/classic --classic
node scripts/check-limits.mjs release/qa210/old/classic --classic --baseline
node scripts/check-limits.mjs release/qa210/new/classic --classic
node scripts/check-upgrade.mjs release/qa210/old release/qa210/new
node scripts/play-route.mjs --url "${URL}classic/" --classic --seek-qu 18
node scripts/play-route.mjs --url "${URL}classic/" --classic --touch --smoke
node scripts/play-route.mjs --url "${URL}classic/" --classic --browser firefox --smoke
node scripts/play-route.mjs --url "${URL}classic/" --classic --browser webkit --smoke
```

Boards and scores vary. The checks compare game state before and after each transition. The baseline checks expect to reproduce the earlier defects.
