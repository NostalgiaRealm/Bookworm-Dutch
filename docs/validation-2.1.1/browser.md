# Bookworm Dutch 2.1.1 browser checks

On 21 December 2026, all 12 planned gameplay routes passed on the extracted web ZIP. [Browser evidence](browser.json) identifies the archive, browser versions, settings, submitted words, scores, audio observations and the separate WebKit follow-up. Every one of the 753 exported files matched the ZIP. A loopback HTTPS server served only that export. The checks compared successful response bodies with the archive and allowed cache revalidation. Both editions ran without external requests, failed requests, page errors or console warnings.

## Representative games

Chromium ran Classic mode to a natural loss through mouse input and through touch input in both editions. The touch tests rotated between 390 × 844 and 844 × 390. Each test started in a fresh profile, used the normal menus to seek a Qu tile, played a bonus word, used a gem, shuffled, encountered fire, reached game over, checked the score table, tried again and resumed play after relaunch. The solver chose words from a read-only copy of each board. No game state or time was injected.

| Edition | Input | Qu word | Bonus word | First level completed at | Final score |
| --- | --- | --- | --- | ---: | ---: |
| Recompiled | Mouse | QUOTUM | KIP | 4,300 | 6,810 |
| Recompiled | Touch | LAQUE | PON | 4,260 | 7,670 |
| Classic JavaScript | Mouse | QUO | LOG | 3,660 | 6,430 |
| Classic JavaScript | Touch | QUO | LEF | 3,310 | 6,220 |

Both editions also passed shorter checks in Firefox, WebKit and installed Chrome, and in Chromium at the root and `/classic/`. The other runs used `/bookwormdutch/` and its `classic/` subdirectory. All checked the first tutorial, options, fullscreen, resizing, invalid words, dragging and backtracking. Each played three Action words, relaunched with the same profile, verified both saved boards and settings, then scored again in Classic mode. Screenshot review included the tutorial, invalid selections, options, level and game-over books, and scores. These checks cover representative play. Browser touch emulation is separate from Android device testing.

## Audio observation

The probe detected nonzero Web Audio signals before output and advancing music positions in both sessions of each route. It does not measure speaker output or guarantee correct timing. In WPE WebKit 26.0 the recompiled game's Classic music sometimes reported a position over 70 seconds almost immediately. Two additional WebKit runs reproduced the observation. In the instrumented run, the position changed from 0 to 71.848 seconds within 600 ms of calling play, with playback rate 1. The game created a fresh audio element and did not set its current time.

A plain page played the same menu, Classic and Action Ogg files as blobs through WPE WebKit four times each. All 12 short plays reported ordinary progress. A [separate output recording](webkit-music.json) then checked a real track change in three fresh WPE game sessions, five standalone plays of the 200.08-second Classic track and four plain-page switches from menu to Classic. The monitor recorded mono 48 kHz PCM at 16 bits. In one game session the media clock reached 79.332 seconds after about five seconds. The final second of captured output was silent. The other two game captures had signal and ordinary progress. All five standalone starts had signal and ordinary progress.

A plain HTML button that starts an AudioContext and changes from menu to Classic Ogg blobs after 575 ms reproduced the jump and silence in one of four attempts. Another attempt reported a shorter duration. No game code was involved in this control. This limitation was observed on the headless Linux WPE runner. Its precise cause and applicability to other WebKit platforms remain unknown. The submit click follows a separate decoded Web Audio path.

## Repeating a route

Serve the extracted ZIP over HTTPS. From the project root with the pinned Playwright browsers installed, use a fresh output directory for each run.

```sh
node scripts/play-route.mjs --url https://localhost:8443/bookwormdutch/ --seek-qu 18 --out release/check-recomp
node scripts/play-route.mjs --url https://localhost:8443/bookwormdutch/classic/ --classic --touch --seek-qu 18 --out release/check-classic
```

Add or remove `--touch` for the other Chromium input method. Replace `--seek-qu 18` and `--touch` with `--smoke --browser firefox`, `--smoke --browser webkit` or `--smoke --channel chrome` for shorter runs. Boards vary. The WebKit runs used the Playwright WPE MiniBrowser with its runtime libraries on Linux.
