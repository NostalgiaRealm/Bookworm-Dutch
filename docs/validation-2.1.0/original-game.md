# Original Dutch Bookworm on Windows XP

On 21 December 2026 the Dutch Zylom game opened both edited saves from the port. It resumed both boards after a full exit and wrote files that the two public websites could continue.

## Which copy ran

The original activated Wine prefix was missing. A separate Zylom collection contained `Woord/bookwormsetup.exe`. The standard installer identified this copy as a 60-minute trial. Its title screen reported **Version 1.30**. The first launch, tutorial, saves and reloads all used the ordinary game controls on an offline, disposable Windows XP disk. The installer showed a blank window under Wine 11.15 and the extracted launcher exited before the menu there. The working test used the installer on Windows XP.

All 391 original resource hashes in the [asset manifest](../../public/assets/manifest.json) matched. The executable and gameplay DLL differed from the previously recorded activated installation. This verifies the Dutch trial's game menus and the save format. The [separate x86 check](../native-reader-210.md) covers the retained reader from the activated installation.

| File from the collection | SHA-256 |
| --- | --- |
| Bookworm installer archive | `b81e9e222d2344e38d215e90da145dbec74739e0ba914f9de5b310e89728e3cf` |
| bookwormsetup.exe | `e372c40a7393c406a0799936a2e55b859c2cdddedfb8ed450fedc6e313d4102f` |
| Bookworm.exe inside the installer | `d9ee9d1d6d1e3fa85445daa25424ee269a81507ce0c5b557a55975fc395be1f4` |
| Bookworm.dll inside the installer | `4683cb617871ddfc40f709024e0bfbcf2cec6aee6c920911f2f5a4ad2a2f93ec` |

## Port to original game and back

1. A new player named Leesproef saw the tutorial. Playing PET scored 210 and confirmed the native save directory.
2. With the game closed, the two [edited 20,702-byte exports](../native-reader-210.md) were placed in the disposable player's folder as `players/Leesproef/classic.dat` and `players/Leesproef/action.dat`.
3. After launch, **Klassiek spel** and **Actiespel** each offered **Verder**. Both showed 4,210 points with HET selected on the same three tiles. **Voer in** added 810 points. In each mode Lex opened his mouth, the letters flew toward him, the score label rose and the spaces refilled. The game was saved in both modes and closed completely.
4. After restarting, both boards returned at level 2 with 5,020 points. The Classic left column began R, P, E and the Action column began K, O, H. BED scored 240 on each board. A fire tile appeared in Action. Saving and exiting produced two 20,700-byte files, each with 11 words and HET as the best word.
5. The [recompiled website](https://games.nostalgiarealm.com/bookwormdutch/) and [Classic website](https://games.nostalgiarealm.com/bookwormdutch/classic/) each imported both files through the file chooser in separate Chromium 145.0.7632.6 profiles. The check compared all 52 letter and tile-type pairs with the parsed files, downloaded the unchanged saves byte for byte, resumed the boards and scored another word. All four reloads restored 12 words and the expected score without a script error.

| Mode | Windows XP after HET | Windows XP after restart and BED | Next word in each browser edition | Recompiled after reload | Classic site after reload |
| --- | ---: | ---: | --- | ---: | ---: |
| Classic | 5,020 | 5,260 | JOU (+330) | 5,590 | 5,590 |
| Action | 5,020 | 5,260 | OCH (+360) | 5,620 | 5,620 |

| File written by Windows XP | SHA-256 |
| --- | --- |
| classic.dat | `e1db932c8dc5857c495ca48c0a8c2230f9b58f0ee91120095ace63680b84ee53` |
| action.dat | `4ccfba959eade60cb146cc27656674112285368385c8b2d34d4267cb1bdf94e0` |

## Submit sound

The guest recorded stereo PCM at 44.1 kHz. Normalized cross-correlation with the shipped Ogg effects identified `nextselect` for all three tile clicks in PET and in both plays of BED. HET was already selected in the edited files. The five successful button submissions each produced `buttonclick` on press and `wordcomplete` on release. The click preceded the word cue by 50–60 ms with a simulated 60 ms hold. This depends on the player's press duration. The three rising notes followed the word cue at approximately 180–190, 290 and 380–390 ms. These are sample observations under virtualization. They do not establish frame-accurate synchrony.

The 2.1.0 ZIP played the tile sounds and the word cue but omitted the press sound. The shared [board control](../../src/tap.js) now exposes a press callback. [Voer in](../../src/main.js) plays the click for a primary press with a valid selection. Touch release and its compatibility click still submit just once. The [regression test](../../tests/tap.test.js) covers event order, touch, secondary input and keyboard activation.

Chromium checks identified decoded effects when their Web Audio sources started. The released web ZIP and fresh builds of both editions were each tested with mouse and portrait touch input. The missing click reproduced in all four release cases. Each new build played three tile cues, one press click, one word cue and three rising notes. Each case saved and recovered its score and letters after reload. This correction was made on `main` after publication. The 2.1.0 tag, downloads and deployed files retain the release behavior.
