# Android Chrome checks for 2.1.1

Both editions passed on 21 December 2026. A read-only Android 16 emulator ran Chrome 158.0.8127.125 on the Medium Phone API 36.1 profile with SwiftShader, x86-64, a 1080 × 2400 display and density 420. The tests used the extracted [release ZIP](SHA256SUMS) served over loopback. Each edition had one full run and one separate portrait sound check, each on a fresh origin. [Recorded measurements and cue sequences](android.json) include the archive hash.

## Voer in

A touch on **Voer in** with no letters selected produced no click on press and only `bad` on release. The score and move count stayed at zero. Tapping three tiles played `nextselect` three times. Holding **Voer in** for 180 ms started `buttonclick` once. The selection and score stayed unchanged until release. Releasing started `wordcomplete` followed by the rising notes, scored exactly one move and left a playable board.

| Edition | Word | Score after release | Score after reopening |
| --- | --- | ---: | ---: |
| Recompiled | BYE | 390 | 390 |
| Classic JavaScript | ACH | 330 | 330 |

The check compared the game ID, level, moves, bonus, score and all tile IDs, letters, types and heat after reopening. It identified decoded effects by the SHA-256 of their source bytes and recorded starts on a running Web Audio context. Emulator audio output was disabled. Speaker playback, physical Android devices and iOS were outside this check.

## Play and rotation

The [phone test](../../scripts/check-phone-210.mjs) used Chrome touch events for a new player, the tutorial, Classic mode, options, level two, shuffle and a cached restart with the same burning board. It then tested drag backtracking, invalid words, fullscreen exit and re-entry, and rotation during play and in Options. All 52 tiles passed nine hit tests each at 411 × 834 and 914 × 331 CSS pixels. No targets overlapped, clipped or blocked input. Screenshots showed the score, flame, tile letters, level book and Options in the tested layouts. After rotating back and submitting another word, the saved scores were 5,060 and 5,300 respectively.

## Timing and memory

Chrome applied 8× CPU slowdown, 5 Mbit/s down, 2 Mbit/s up and 100 ms latency for loading, play through level two, the fire scene and restart. An arithmetic sample went from 2.0 to 16.4 ms and from 2.1 to 15.9 ms. Both cached restarts transferred zero additional bytes.

| Edition | Cold menu / first selection | Cached menu / first selection | Level-up word to input | Distinct fire frames / submissions | Frames/s |
| --- | --- | --- | --- | ---: | ---: |
| Recompiled | 12.76 / 18.97 s | 2.91 / 5.62 s | 6.07 s | 404 / 420 | 57.70 |
| Classic JavaScript | 11.88 / 17.35 s | 2.98 / 5.32 s | 6.35 s | 403 / 420 | 57.56 |

Each seven-second sample counted distinct fire glow changes submitted to the visible canvas at 800 × 360 CSS pixels and DPR 2. Both exceeded the 30 fps target. The 95th percentile gaps were 23.5 and 22.7 ms. Physical display timing and speed differences between releases cannot be inferred from these single emulator samples.

The sampled JavaScript heap peaked on restart at 22,758,796 and 24,735,148 bytes against a reported 1,070,000,000-byte limit. After four additional unthrottled save and resume cycles, forced-GC samples grew by 133,764 and 102,048 bytes. Backing storage was unchanged. These short runs exclude unsampled peaks and native allocations and cannot establish long-term memory behavior.

To repeat the full runs, use the [Android procedure](../validation-2.1.0/android.md#repeat) with the 2.1.1 ZIP. For the separate sound check, start a fresh profile in portrait, submit an empty selection, then tap three adjacent tiles forming a valid word and hold and release **Voer in**. Leave the game, reload and resume.
