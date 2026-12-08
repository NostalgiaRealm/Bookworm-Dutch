# Original Dutch Bookworm assets

The public source includes the converted graphics, typography, sound effects,
Dutch dictionary and strings, and music in `public/assets/`. Normal development
and builds use these files directly, without the original installation.

To reproduce the bundle from an authorized installation, run these commands from
the project folder, replacing `../Bookworm Deluxe` with your installation path:

```sh
python3 scripts/import-assets.py --source "../Bookworm Deluxe"
python3 scripts/extract-dictionary.py "../Bookworm Deluxe" public/assets/data/dictionary.json
```

Conversion requires Python 3 with Pillow, and `ffmpeg`/`ffprobe` with the libopenmpt
demuxer, Vorbis and libmp3lame encoders. A full import requires an explicit
`--source` path; `--skip-music` keeps existing music renders. No original
executable runs during importing, and original files are not changed. Manifests
retain relative original filenames and hashes, but not the local installation path.

## Contents

| Output | Contents |
| --- | --- |
| `public/assets/images/` | 160 PNG images, including every original sprite, mask-only sprite, background, UI state, and effect strip |
| `public/assets/fonts/` | 20 RGBA bitmap font sheets, all original text descriptors, and parsed `metrics.json` |
| `public/assets/sounds/` | 53 original Ogg sound effects and voices copied unchanged, plus a Vorbis conversion of the original silent `blank.au` |
| `public/assets/music/` | Eight playable MO3 subsongs rendered to Vorbis, plus a separate menu loop |
| `public/assets/data/strings-nl.json` | All 124 Dutch localization/configuration entries, including original letter frequencies and values |
| `public/assets/data/dictionary.json` | 176,221 normalized Dutch words and the original bonus-word list |
| `public/assets/ranks/` | All 32 original 150×150 rank portraits cropped without resizing, with Dutch names in `manifest.json` |
| `public/assets/manifest.json` | Dimensions, URLs, source files and SHA-256 digests, music timing, and audio durations |
| `docs/asset-previews/` (local only) | Generated contact sheets for backdrops, UI/tiles, Lex, and effects |

The data dictionary is handled separately by the game rules importer. The media
manifest records its source digest but does not transform or filter dictionary
content.

## Image transparency and fonts

The original SexyApp convention stores a color image as `name.gif` and opacity as
`_name.gif`. The importer keeps the color pixels, uses the grayscale mask as the
alpha channel, and exports an RGBA PNG. If only an underscore image exists, it
becomes a white sprite with the original opacity. `tintable: true` in the manifest
identifies those sprites. Tint using Canvas `source-in` compositing.

Font metrics are keyed by original font name. Each entry has `image`, `ascent`, and
`glyphs`, keyed by character. A glyph contains `rect: [x, y, width, height]`,
`advance`, and `offset: [dx, dy]`. Optional `kerning` maps two-character pairs to
original spacing adjustments. Draw the glyph at
`(cursorX + dx, baselineY - ascent + dy)` and add `advance` to the cursor. The exact
original descriptor is retained next to the converted sheet. White fonts can be
tinted; `GoldScore`, `GoldScoreHeated`, `Lockergnome14Outline`,
`LockergnomeSmallColor`, `CourierFinalDraft20Bold`, and `Verdana18BoldColor` preserve
their original baked colors.

The tile alphabet is `images/font_tile_letters.png`, a tintable 59×1534 sheet with
26 vertical 59×59 cells. The original 15×150 tile digit sheet is ten vertical
15×15 cells. Tile and effect animation strips retain their original dimensions
and are not resampled.

## Music

The embedded module credits Peter Hajba (2003) and documents nine song positions.
libopenmpt exposes eight playable subsongs; the documented silence/break position
is not a separate playable subsong. Static module metadata and libopenmpt's
reported subsong start orders agree on the following map:

| Track | Subsong | Start order (hex) | Duration (seconds) | Playback |
| --- | ---: | --- | ---: | --- |
| `classic.ogg` | 0 | 00 | 200.08 | Loop |
| `menu.ogg` | 1 | 1B | 87.06 | Intro and first menu cycle |
| `action.ogg` | 2 | 25 | 83.68 | Loop |
| `classic-danger.ogg` | 3 | 33 | 15.36 | Loop |
| `scores.ogg` | 4 | 36 | 26.22 | Loop |
| `action-gameover.ogg` | 5 | 3B | 7.80 | Once |
| `classic-gameover.ogg` | 6 | 3D | 7.96 | Once |
| `action-danger.ogg` | 7 | 41 | 12.80 | Loop |
| `menu-loop.ogg` | 1 | 1C | 71.70 | Loop after `menu.ogg` |

The menu loop begins 15.36 seconds into its subsong, verified by libopenmpt's
`set_position_order_row(0x1C, 0)`. Rendering limits stop at the module's reported
loop boundaries, excluding decoder end padding. Vorbis encoding uses quality 6
at 48 kHz stereo. The browser's sound policy still requires a user gesture before
audio playback can begin. Native BASS interpolation/mixing can differ slightly
from libopenmpt; these are renders of the original composition and samples.

## Icons and provenance

The source icon assets use the original letter **B** tile. `favicon.ico` is an
exact copy of the retained `icon-original.ico`, including its native 16, 32 and
48 px images. `icon.ico` retains those original image payloads unchanged and adds
64, 128 and 256 px sizes scaled from the original 48 px artwork. `icon.png`
(512×512) and `icon-256.png` use that same artwork, with nearest-neighbor scaling
to preserve its pixel colors. `icon-original.png` preserves the native 48 px image.

Run `python3 scripts/import-assets.py --icons-only` to regenerate these assets
without importing the game media again. The favicon, mobile home-screen icon,
Electron window and Windows/Linux packaging configuration reference these files. The supplied 1.0.1 builds predate this artwork.

REA's target-free PE resource parser inspected the exact supplied executable:
`ev_48a582c203bcf00e11a71ad70eadeacbbce38417daba0a827a07fcad0d6f38ec`.
The private retained record is `docs/evidence/assets-pe-resources.json`. It observed 21
resource payloads and two icon groups; their icon references and lengths matched.
Raw REA snapshots, this resource record, the reconstructed native DLL and workstation
captures remain local; they are not required to build or run the public source.
This is static resource evidence, not runtime evidence. The original executable
SHA-256 is `bd1e3e7f3d4a13b17f356e964b0452007544bff7126560f3d041bbd82799a059`.

Asset availability does not prove every animation or sound is triggered at the
original time. Gameplay/runtime validation must separately establish that.

## Renderer verification and remaining animation limits

The score page uses the original background and bitmap font. Its side-panel
alignment, ten score rows, three best-word entries, three longest-word entries,
and two-line word/player layout were recovered from native drawing code at
`0x43da10` (see [score drawing evidence](score-render-pseudocode.txt)). Original menu sprite positions
and Lex's idle position were matched against screenshots. Tile alphabet and pip
art were inspected directly: Q is already rendered as `Qu`, and pip cell zero is
blank, with one/two/three pips in cells 1–3/4–6/7–9 respectively.

The renderer uses original art for Lex, tiles, particles, feeding and falling.
[animation-evidence.md](animation-evidence.md) records recovered native frame
order, timing, spring/arbitration, gravity, feeding, sounds, particle distributions,
countdown, glow phases, spin, and game-over/book transitions. Playback uses10 ms
steps independently of refresh rate. The57x282 fire base uses its FIRST57x57
pixels; separate57x57 effect strips animate. Installed surprise sprites are not
triggered because the native image vector excludes them. Visual RNG alignment,
exact UI widget arbitration and canvas blending remain validation limits.

An Electron smoke render exercised normal play, all implemented Lex phases,
burn/glow effects, scores, tutorial, and help with no rendering exceptions. The
resulting PNGs are retained locally in `docs/asset-previews/render-*.png`, outside
the public source archive.

## Safari audio fallback

All 54 sound effects and nine music tracks now include MP3 siblings. Original Ogg files were verified as Vorbis; MP3 codecs and all fallback SHA-256 values were checked. `scripts/import-assets.py` produces both formats using four ffmpeg workers, libmp3lame quality4 for effects and quality3 for music. Manifest entries expose `fallbackUrl` and `fallbackSha256`. The original Vorbis remains the preferred format, with MP3 selected when the browser cannot play Vorbis. MP3 compatibility has been verified at the file/decoder level; older iOS Safari hardware playback and loop boundaries remain a device validation item.
