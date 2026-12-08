# Native animation evidence and port changes

Target: the activated Dutch runtime image `docs/Bookworm.runtime.dll`, SHA-256
`e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27`.
The image was reconstructed from an isolated Wine process after decryption.
REA/Hopper classifies the records below as shipped-artifact static evidence;
they establish code and data from that image, not a frame-by-frame native/port
runtime comparison. First audit: `animation-analysis.rea.json` and `animation-evidence.rea.json`.
Second audit: `animation-parity-2-analysis.rea.json` and
`animation-parity-2.rea.json`. Readable `parity2-0x*.txt` dossiers include evidence IDs.

## Recovered and implemented

- **10 ms simulation tick.** Constructor `0x48ff20` stores 10 at app+0x450;
  main loop `0x484970` uses that interval divided by speed (default 1.0).
  Evidence: `ev_c3dcd6a0ca33a06096376faf482efea9db6cf257442154a6924e6bfe136f4eb7`
  and `ev_e4845e5c8465858be17b6691ed591d5047d5776dd2e40cb1631bb4a3b2328bd3`.
- **All 36 Lex sequences.** Table `0x4e2c30` has 50 image/duration pairs per
  400-byte record. Update `0x4431f0` waits duration×2 simulation ticks.
  `docs/animation-lex-sequences.json` retains the complete decoded table and
  image vector. The renderer now uses the original frame order and 20 ms duration
  units instead of guessed mouth cycling. Slurp is 320 ms; giggle is 800 ms;
  danger sweat/facing is 1000/200 ms; blink patch is 100 ms followed by idle.
  Evidence: `ev_70739ab5482cc0e32ddae47bb42c06329ffd914e562a5a88c2924d3f5c72e9f5`,
  `ev_0cee77fdeb81c326a86d8a993e2f33386a75c7642a4aaf84b20e16c8a7d56637`.
- **Lex compositing.** Draw `0x443030` uses the headless body under expression
  frames and the complete idle body under the blink patch. Eating has a different
  vertical offset. The loaded native image vector contains no `lex_wow_*` images,
  despite those files being installed; the guessed automatic wow was removed.
  Evidence: `ev_a5c44a7144ae3abd2d8851df14299fa4513be8b005b0879160f19229734fb3eb`,
  `ev_bde325258f5e2d388e30c4bfe124a8c97bda3c08fdc39096d0c2c6f974431aa7`.
- **Falling.** Native board update increases velocity by 0.2 pixels per tick,
  then adds velocity to y. It clamps at the destination and zeros velocity;
  there is no landing bounce. Impact sound requires speed >4 and is throttled
  to one per 4 ticks. Collapse `0x424e30` spawns the lowest new tile at
  -64-random(0..63), then subtracts 57+random(0..79) for each higher new tile.
  The renderer evaluates the same discrete gravity sum independently of refresh
  rate, replacing the previous easing, stagger and bounce.
  Evidence: `ev_b64244ef11c94b0c31aa368e4e4b8f33bf0003afe9035d148326a07430539bd5`,
  `ev_dafbe353adaad321dd9d0073b9b94beb5f8690615a2a23e3b8a921b93cfd2980`.
- **Feeding chain.** Update `0x43cf90` shrinks tiles by 0.98 per tick and moves
  each toward the preceding tile, with the first targeting Lex position+(34,44).
  Attraction increases by 0.003 per tick, coordinates use truncation, and both
  distances must be <2 to remove a tile. Chomp plays when a tile arrives, at
  most once per 40 ms. When the list empties, native sequence30 plays:
  eating20 ms, closed mouth100 ms, idle20 ms. The renderer precomputes the chain
  on 10 ms steps and returns the sound schedule. Tiles no longer rotate on
  an invented curved flight. The native submit calls collapse immediately, so
  falling and feeding proceed concurrently.
  Evidence: `ev_7e59009d2d4af7ca45824049cf296c8ac28f05099347c5e55ffd585d3742e455`,
  `ev_1ba5afd5cf405d4769e3cd1e15dc52af291e4fb5847ff19852b264a80d33784b`.
- **Pitch sequence.** Submit `0x4296b9..0x4296db` copies current word string
  length (expanded Qu) into note count, sets note index0 and initial timer20.
  Board update plays `min(noteIndex,7)+4`, then waits10 ticks for the next note.
  Thus up1 starts200 ms after submit; later notes are100 ms apart, cappedup8.
  `up9` is installed but this path does not select it. Initial submit sound is
  wordcomplete, or redtilecleared if the word contains fire; chomp is an arrival
  effect. Evidence: `ev_7c157435bac25a8003e627ddf94ab72b3081a0796ad17de65bfe589bef6095f5`
  and the board-update record above.
- **Burn.** Native burning waits20 ticks, then advances its particle emission
  edge through57 pixels:770 ms total. Eight particles emit each tick including
  the initial wait. Draw0x41d8f0 does not consume the edge field, so the tile
  stays whole until removal. The previous570 ms clipping interpretation was
  corrected. Falling waits770 ms; tileburn sound occurs at200 ms.
- **Lex movement and arbitration.** 0x4431f0 uses spring .0515, damping .54 and
  .1 velocity snap threshold on10 ms ticks. Lex defaults to(60,210); the book
  targets(34,204). Eating begins when the leading tile crosses x233 and Lex is
  idle/at rest or sweating; final chew lasts140 ms. Hover glow changes .075/tick,
  blink chance is1/500, and danger uses sequence27 plus8 sweat frames at60 ms.
- **Tile composition and glow.** 0x41d8f0,0x423910 and0x434110 establish normal
  black letters, selected white (gray on gold), charred gray, gem base alpha
  176/255, native gem highlight and triangular glow phases. Resistance below
  fire glows instead of the previous invented charred heat overlay.
- **Fire crop.** The base is the FIRST57x57 pixels of the57x282 sheet. Separate
  effect strips use57x57 cells at60/80 ms, including native swapped half overlays.
- **Spin.** Seven57x57 frames use
  `trunc((progress*4.75-(column+nativeRow)*.25)*8)` over100 ticks. Even columns
  include unused native row0. Old faces remain until the diagonal spin arrives.
- **Particles.** 0x43ac00,0x43ac60,0x43b270 establish discrete trajectories and
  lifetime-based sprite selection. Burn emits8/tick, vx=(random(57)-28)*4/57,
  vy=(random(1000)-300)*.001, gravity.01, decay=.02+random(1000)*.001*.05,
  with1/16 small embers. Game-over uses the recovered700-particle distributions.
- **Game over and book.** Counters initialized at0x421f74 wait for readiness,
  then char board/Lex and emit700 particles at600 ms, fade additive white over
  1000 ms, and open the book at1600 ms. Book0x440c20/0x440db0 uses independent
  falling edges, .15 gravity, -.4 bounce and530 ms sine banner/footer reveal.
- **Floating text.** Draw0x4468e0 uses white RGBA and final100 ms alpha fade.
  A changed color-phase field is unused by drawing; no rainbow is invented.
  Score0x423090 uses GoldScore at the supplied coordinates, board-clamped, with lifetime
  clamp(trunc(score/3),150,600) ticks. Countdown uses LockergnomeSmallColor at
  x233/y180 for200 ticks. Both rise1px/20 ms.
  The later [selection audit](selection-evidence.md) identifies pointer-submit
  coordinates as the selected tail's x+28,y+28, regardless of the release tile.
- **Hover and reward speech.** 0x442f80/0x442c70 establish personalized warning
  text, Verdana12Bold,106–213px width, original bubble/tail and750 ms repeat delay.
  Reward speech waits until idle: gold verygood/excellent/awesome33/33/34%;
  sapphire fantastic/astonishing50/50%; diamond incredible/unbelievable50/50%.
  Exact native sequences replace the previous unconditional long-word awesome.

## Integration

`showCountdown(seconds, time)` creates a native floating countdown label; it can
be called without resetting tile animations. Active tile animations are retained
when action-mode events leave their destinations unchanged.

`animateBoard(board, removed, events)` returns
`{duration, feedingDuration, sounds: [{name, delay}]}`. Delays and duration are
milliseconds relative to the call. It returns chomp and piece_hit events;
main schedules note sounds separately. `reactSequence(index, time, loop)` uses
any exact native sequence. `reactVoice(name, time)` maps voices whose native
call sites were verified, and returns0 for unmapped voices rather than inventing
lip synchronization. `react('scramble')` selects native sequence26. `setTime(gameTime)` supplies a
pausable clock. `setLexTarget(x,y)` uses the native spring. `isBusy()` includes
falls, feeding, finite speech, spin and movement. `beginGameOver(time)` returns
1600 ms. `setHoverText(text)` and `setLexHover(bool)` control the warning.
`message={score,time,x,y}` supplies the score popup; `resetGame()` clears all
presentation transients while retaining assets.

## Verification and remaining limits

The earlier Electron canvas smoke rendered the board, sampled feeding/falling phases,
menu, native score screen, first-time tutorial and help without exceptions.
A timing probe exercised 3,4,5,7,10,15,26 and52 feeding tiles; feed durations were
890–1960 ms and no case reached the defensive1000-tick bound. The largest total
animation duration in that probe was2100 ms. These are port test results, not
measurements of original play.

On 2026-12-04, the source unit suite passed all 72 tests, including the ten in
`tests/animation.test.js`. Those animation tests cover Lex spring independence
at 60/144 Hz, frozen clocks, fire/spin frame boundaries, gravity and particle
lifetime, 770 ms burn and spawnY handoff, 600/1600 ms game-over counters, and
bonus-label/panel timing. Book entrance and time formatting have separate tests
in `tests/book-motion.test.js`.

Retained renderer previews include `asset-previews/render-spin.png`,
`render-hover.png`, `render-flash.png` and `render-scorched.png`. The archived
desktop/platform reports and version 1.0.1 build report date from 2026-10-14;
they were not rerun by this documentation update. The later source-only pointer
report does not refresh those packaged-renderer checks. See [verification](verification.md)
and [selection evidence](selection-evidence.md) for report scope.

Remaining limits: native visual/gameplay RNG streams share a global index that
saved games omit, so an imported save cannot establish identical future random
choices without that missing state and matching update order. Canvas compositing/filtering and font blending may differ
slightly from the original software renderer. Warning-bubble placement/visibility
arbitration and rare overlapping voices/effects have not received a complete
synchronized runtime replay. Static formulas and port tests do not prove complete
visual or functional identity. Defunct online scores are excluded by the owner's
request; obsolete update and registration services are outside this activated-game port.


## Final bonus-word and hint audit

This audit used the retained REA bundle and runtime disassembly without reopening
Hopper. Bonus completion0x4284c0 is recorded as
`ev_0e260d49ec1871253d8133ba38c1345f8d0473e80bca29f2107e228d83bb1e87`.
It plays sound27 (`bonusword`) and Lex sequence12 immediately; the sequence is
520 ms. It formats `X_BONUS` and creates a distinct floating label at inputY+60,
leaving the regular GoldScore result independent. `showBonus(amount,text,time)`
implements this, while main plays the sound.

Floating helper0x4232c0
(`ev_fb0b533dad625c89870d8e80c6cff75cf31d903f44dcca05b6fd29ed7430e88e`)
uses LockergnomeSmallColor, leftx233,200-tick lifetime and a previous-live-label
stacking floor of previousWidgetTop+36. Constructor0x4469d0 clamps horizontal
position to the board. Simulation uses10 ms ticks; labels rise1px every20 ms and fade over the final100 ms.

Bonus panel0x445c10
(`ev_5b01f246e2f0ccbbff6ed73f7c1e9e484532db7c180afcf50832c650e4c8f10c`)
moves2px on each second update. Show0x41d188 targets410; hide/completion targets
screen height480. Completion clears the active word while the panel exits;
425779–4257cc waits until it is hidden before revealing the next word. The
renderer models both700 ms legs without changing gameplay's already chosen word.
Draw0x445f10/446000 uses backdrop_bonus atx10, a centered word atx112/y+25 and
app+1140 (`CourierFinalDraft20Bold`, table5072a8 index11). Native arrows use a
48-tick cosine wave with amplitude2.5, leftx4+wave, rightx200-wave and topx100,
y=panelY-38+wave. Their glow starts10 and loses.025/tick. The animation tests
include bonus-label independence/stacking, exact sequence12 and paused panel timing.

Hint dispatcher0x42a120 has one recovered incoming direct call,0x427838, in
native update0x4256f0. Its evidence ID is
`ev_1828b13a264788700eb85adf951c4fde698a51ce4bbd6a59bea980a4ea259871`.
The caller loads the hint ID fromboard+3bc. Searching all retained disassembly
writes to this direct offset finds initialization, native save/load, ID1 at
426b5f, ID2 at4250d7, ID4 at42909e, and ID10 at4251fe; no write of5–8 was found.
A byte scan of the exact runtime image also found no literal pointer to42a120.
This supports treating5–8 as unused catalog entries in ordinary native play,
but is not a formal proof against every indirect alias or modified-save path.
The associated input methods are implemented; no speculative auto-popup trigger
was introduced.
