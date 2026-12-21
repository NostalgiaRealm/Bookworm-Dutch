# Android Chrome on a slow connection

On 21 December 2026 both editions exceeded the 30 fps target in a level-two fire scene. [Measurements](android.json) include starting conditions, timings and memory data for the previous release, earlier candidates and final web files. This is a representative emulator check. It cannot predict every physical device.

## Conditions and input

- Android 16, Medium Phone API 36.1 read-only emulator, x86-64, 1080 × 2400 pixels, density 420, SwiftShader, Chrome 158.0.8127.125. The emulator used an isolated test session. Its audio output was disabled. Browser and desktop audio were tested separately.
- Chrome applied 8× CPU slowdown, 5 Mbit/s down, 2 Mbit/s up and 100 ms latency together. A local arithmetic sample took 2.0 ms before throttling and 14.4 or 14.8 ms afterwards. Median cold header times were 104–105 ms. The local server was reached via ADB reverse. The game used no worker.
- The [phone check](../../scripts/check-phone-210.mjs) opened a new origin for each run. After the first responsive menu it created a profile, opened the tutorial, entered Classic mode and selected a tile. Gameplay time includes those inputs. The test continued through level-up and a shuffle to a fire board. The cached restart reopened the exact same board, including tile IDs and heat.
- With throttling off, the test rotated during play, exercised the options screen in each orientation, exited and re-entered fullscreen, checked drag backtracking and dictionary feedback in each orientation, then submitted a word on the rotated board and saved. The final scores were 4,890 in the recompiled edition and 4,320 on Classic.
- Portrait measured 411 × 834 CSS pixels and landscape 914 × 331. The browser hit all 52 tiles at nine interior points apiece. The smallest measured tile widths were about 56 and 37 CSS pixels. A first run detected overlapping Options and Shuffle targets in landscape. The new shared boundary is y = 217. No overlaps, clipping or blocked targets remained in either edition. Reviewing the captured frames confirmed the labels, score, flames and tile layout remained visible.

## Timing

| Version | Cold menu / first selection | Cached menu / first selection | Level-up word to responsive board | Distinct fire frames per second |
| --- | --- | --- | --- | --- |
| 2.0.1 recompiled | 14.63 / 21.04 s | 2.17 / 5.68 s | 7.21 s | 25.83 |
| Earlier 2.1.0 recompiled | 12.41 / 18.86 s | 3.32 / 6.58 s | 7.23 s | 26.13 |
| Earlier 2.1.0 Classic | 12.19 / 18.91 s | 3.33 / 6.13 s | 7.21 s | 25.67 |
| 2.1.0 recompiled | 12.39 / 18.83 s | 3.29 / 6.28 s | 6.40 s | 30.79 |
| 2.1.0 Classic | 11.90 / 18.06 s | 3.37 / 6.14 s | 6.67 s | 31.07 |

At 800 × 360 CSS pixels and DPR 2, the test counted changes to a fire tile's glow on frames actually submitted to the visible canvas over seven seconds. It measured 216 distinct frames in 221 submissions and 218 in 223 respectively. The 95th percentile gap between changes was 45 ms or less. This is a measure of game updates submitted for display. It does not measure physical screen scanout. Screenshots, heap probes and garbage collection were outside the timed interval.

Caching stationary letter strips alone still yielded 26.28 and 26.55 fps. Small touch screens in landscape now render the original 640 × 480 board, reducing pixels processed by three quarters versus the 1280 × 960 backing canvas. Portrait restores the higher resolution for cropping. Neither frame timing rules nor the game clock were accelerated. The cache keeps moving pieces, heat, fire, selection and other effects in their original draw order. The [regression test](../../tests/stationary.test.js) covers tile order, positions and invalidation.

The recompiled cold phase through gameplay went from 215 requests to 11, and Classic made 10. The new web builds fetched complete validated tracks instead of partially buffering them. The recompiled cold phase transferred about 13.00 MB compared with 8.09 MB before. Classic transferred 12.91 MB. The new builds transferred no additional bytes on a warm restart. Their warm menu took roughly one extra second despite using cached files. The cost includes integrity checks, decompression and bounded decoding. The level changes made no new requests. A single run per configuration cannot resolve small differences in random boards or scheduling.

## Memory

The observed JS heap limit was 1,070,000,000 bytes. Peak sampled live JS heap for the recompiled game was 16,844,316 bytes on warm restart. Classic peaked at 18,067,408 on cold launch. Both retained more than 1.05 GB of reported headroom. The level-up samples were 13.28 and 13.10 MB. Renderer surfaces, media, native allocations and potentially brief peaks between samples are outside that estimate.

After four additional save, menu and resume cycles, forced-GC samples increased by 143,144 and 111,144 bytes respectively. Reported backing store size did not grow. The same board remained playable throughout. This small increase over a short test does not establish a leak or prove that growth eventually stops.

## Repeat

Use a disposable Chrome emulator and the [existing AVD procedure](../platform-validation.md). Serve the extracted ZIP on port 4187 from a clean directory, forward Chrome's debugging socket to 9229 and assign a fresh reverse port per run. Use the same port within one run so the cache and profile survive. Reserve an uncontended interval.

```sh
adb -s emulator-5580 forward tcp:9229 localabstract:chrome_devtools_remote
adb -s emulator-5580 reverse tcp:4182 tcp:4187
adb -s emulator-5580 reverse tcp:4183 tcp:4187
node scripts/check-phone-210.mjs --serial emulator-5580 --url http://127.0.0.1:4182/ --out release/phone-main
node scripts/check-phone-210.mjs --serial emulator-5580 --url http://127.0.0.1:4183/classic/ --classic --out release/phone-classic
```
