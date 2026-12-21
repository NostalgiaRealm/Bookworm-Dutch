# Android Chrome checks for 2.1.2

The [results](android.json) cover the recompiled and Classic JavaScript editions in the same web ZIP. On 21 December 2026, Chrome 158.0.8127.125 ran on a read-only Android 16 emulator with the Medium Phone API 36.1 profile, x86-64, a 1080 × 2400 display and SwiftShader. Each check used a fresh loopback origin. The extracted files matched the ZIP byte for byte.

## Music, sound and saved games

Each edition played the correct Ogg file at seven points. The sequence went from the menu to a Classic game, back to the menu, through a reload, into the saved game, back to the menu and into Action mode. At each check a single unmuted media element played at half volume. Its first playing event came within the opening second of the track and its playback position advanced. The board tracks had looping enabled and the menu intro had it disabled.

| Edition | First word | Score after release | Score on resume | Next word | New score |
| --- | --- | ---: | ---: | --- | ---: |
| Recompiled | CUP | 390 | 390 | NON | 510 |
| Classic JavaScript | HEM | 270 | 270 | ION | 390 |

In portrait, touching **Voer in** with no selection played only `bad` on release. Three tile taps played `nextselect` three times. Holding **Voer in** played `buttonclick` once while the selection and score stayed unchanged. Release started `wordcomplete` and the three rising notes, scoring exactly one move. After leaving, reloading and resuming, the game ID, mode, score, level, move count, bonus and the IDs, letters, types and heat of all 52 tiles matched. Each edition kept the second score under its own save key.

The check identified music blobs and decoded effects by matching SHA-256 hashes to ZIP assets. It observed Chrome media playback and Web Audio starts on a running context. The emulator's speaker output was disabled. The [WebKit music investigation](../webkit-music.md) covers the separate Web Audio music path. This Android run provides no physical device, iOS or performance results.

## Touch and rotation

The [Android layout check](../../scripts/check-phone-210.mjs) exercised the first tutorial, help, settings, shuffle and a board with a fire tile. Both editions kept the board intact when rotating in Options and during play. They entered fullscreen by default, exited and re-entered it. The controls passed nine hit tests per target at 411 × 834 and 914 × 331 CSS pixels. No targets overlapped, clipped or blocked input. Screenshots showed the controls, score, letters and fire in both orientations.

The player dragged across three letters and back to the second, cleared, then submitted an invalid word. Both editions showed the dictionary warning and preserved the board. After rotating back to portrait, the recompiled edition saved EEN for 120 points and Classic JavaScript saved PESACH for 1,020 points.

**Profile entry on cold start.** On the first recompiled run the automated touch on **OK** after entering a name left the profile dialog open. The layout check timed out there. A fresh run allowed the keyboard more time to settle and repeated the touch once while the dialog was still visible. The second touch worked and all checks continued. The independent recompiled music check and both Classic JavaScript checks accepted one touch. The cause of the missed touch is unconfirmed.

## Repeat

Follow the [Android setup](../validation-2.1.0/android.md#repeat) with the 2.1.2 web ZIP and add `--layout-only` for each edition. If the profile dialog stays open, wait until the keyboard settles and tap **OK** again. For the separate sound check, use a fresh origin, start Classic mode, submit an empty selection, then tap three tiles forming a valid word and hold and release **Voer in**. Return to the menu, reload, resume the same board, submit another word and enter Action mode. Compare the music and cues with the [recorded sequence](android.json).
