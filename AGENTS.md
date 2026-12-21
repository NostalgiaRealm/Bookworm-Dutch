# Bookworm Deluxe — Nederlands

This is the Dutch Classic and Action word game for the browser and Electron on Windows, Linux and macOS. Version 2.1.2 runs statically recompiled Dutch x86 gameplay in WebAssembly. JavaScript hosts the platform UI, game clock, persistence and animation. Read [the recompilation guide](docs/recompilation.md) before changing any native boundary. The canvas renderer uses imported original artwork and fonts, and word lookup uses the Dutch dictionary shipped with the project. Local profiles hold progress and four high-score tables. The online score service was intentionally excluded.

## Public source builds and independent hosting

For each release, verify a fresh clone of the public GitHub tag can build a playable browser export and personal Windows, Linux and macOS packages using its documented public inputs. Keep the GitLab mirror equivalent. Include the required runtime assets, dependency locks, packaging configuration and restoration steps. Check large inputs by hash. Document any missing public inputs or unverified platforms. Keep personal packaging independent of maintainer credentials, signing and upload steps.

Document how to serve the complete browser export on a separate website. Record the output directory, base path and required MIME types, HTTPS, ranges, headers and cache settings. Test the export from a separate origin with a clean profile through a real gameplay action with sound and save/reopen where supported. Verify the same files are served without depending on the maintainer’s site or original CD. Link the build commands, hosting steps and evidence from README.md and the release notes.

Record the recompiled edition and the archived Classic website separately. Preserve the Classic build input and document the exact published source tag or archive that supplies it. [Shared porting rule](/home/rick/Documents/Work/Ports/preferences/source-builds-and-self-hosting.md)

## Standing rules for port changes

Fix every bug you find in the port, including defects inherited from the original game. Correct behavior takes priority over reproducing a native bug. Cover visual glitches, audio, video and synchronization problems, input, gameplay, saves, crashes, deadlocks and softlocks. Preserve intended mechanics and keep the original files unchanged.

Record every difference you find between the original and the port in the parity report, even outside planned tests. Describe both behaviors, the affected edition and platform, the player impact and the reason if known. Include intentional changes, additions, omissions, fixes to original bugs and unresolved discrepancies. Link existing evidence, flag uncertain comparisons and update the status after fixes and retests. For each bug, include reproduction steps, the intended outcome and the verified fix. Add a regression check and replay the failing path through the next milestone, including save and reload where applicable. Verify that play can continue. Keep unresolved defects open even when the original has the same problem.

This applies independently to the Classic JavaScript website and the recompiled game. Record their results separately in `docs/functional-parity-classic.md` and `docs/functional-parity.md`, respectively.

### Testing scope

[The shared testing rule](/home/rick/Documents/Work/Ports/preferences/functional-parity.md) (Rick, 2026-12-20) decides how much testing this port needs and overrides older requests for full functional parity. A change or release is done when no known crash, hang, softlock or progression blocker is open and these pass:

- **Shared layers:** `npm test` (rules, selection, saves, Classic import) and `npm run check:recomp` after native changes.
- **Representative activity:** Classic mode in the recompiled game from a new player with real inputs: submit words through a level-up, reach game over and a high-score entry, then exit, relaunch and check the resumed board, scores and options.
- **Smoke test:** Action mode, the tutorial and the options in the recompiled game; both modes and the save import on the Classic JavaScript site.
- **Configurations:** Playwright Chromium, Firefox and WebKit; Android Chrome (touch drag, both orientations, resize during play); the Linux packages and the Windows build in a fresh Wine prefix to a visible first screen; fullscreen and resize.
- **Website releases:** the upgrade below and the local request-limit test. **Memory and speed:** heap headroom and the slow Android CPU check during a fire-tile board.

Not required: every level, rank or rare state, a synchronized native replay, long automated jobs. Deeper testing only when Rick asks. README and release notes state plainly what was tested; never claim full parity.

### Website upgrades for returning players and open tabs

Before publication, rehearse the upgrade from the previous release on the same HTTPS origin and release URLs. Simulate an update locally for a first release. Use separate disposable persistent browser profiles with real HTTP and disk caching. Protect real saves. Test three paths on staging and again across the authorized live switch. Prepare the returning profiles and open tabs before switching. Keep local-only tasks on staging.

1. Launch the new build in a clean profile as a control.
2. Play the old build, create a guest where supported, change settings, earn progress and save. Partially cache media through gameplay. Close the browser before the switch and reopen the same profile and URL afterwards.
3. Repeat the setup in another profile. Leave the old tab and its workers running through the switch. Continue without reloading. Clearing or disabling caches, injecting saves or mocking responses alone cannot prove an upgrade.

Enter previously unvisited content, read new ranges of partially cached archives where applicable, play media, advance, save, exit and restart on the new version. Verify settings and progress. Test the Classic JavaScript website and the recompiled website on their own routes, with separate results and save keys. Resume a board, submit a word, try the other mode and check both profiles’ saved boards and scores. Include Classic import using disposable players.

In staging, change validators on byte-identical media. Record `Range`, `If-Range`, `ETag`, `Last-Modified`, status, `Content-Range` and actual transferred bytes. Verify exact `206` ranges and lengths on range hosts. Handle legitimate full `200` responses safely without mixing versions. Fail stale or mixed code or media, worker crashes, stalls, lost state and unnecessary full downloads even when play continues.

Use versioned URLs or equivalent and retain assets needed by old tabs. Preserve validators only for verified byte-identical media on independent staging copies when needed. Never reuse validators for changed bytes. Record reproducible per-version evidence, gaps, fixes and retests in `docs/functional-parity-classic.md` for Classic and `docs/functional-parity.md` for the recompiled game. Distinguish staged results from live verification.

## Release and maintenance

Read [the 2.x checks](docs/functional-parity.md), [the separate JavaScript checks](docs/functional-parity-classic.md) and [hosting instructions](docs/hosting.md). Keep the archived files in `classic-src/` and their checksums intact. The Classic builder reads those files, applies the shared UI and storage patches and writes a disposable `dist-classic/`. Build both web editions with `npm run dist:web`. The desktop builds contain just the recompiled edition. Never edit generated output as a source fix.

Review `src/download.js`, `scripts/asset-packs.mjs`, `src/audio.js` and `src/tap.js` for loading, sound and touch controls. Use `node scripts/check-webkit-music.mjs path/to/extracted-web-build` to check both editions after music changes. See [the music tests](docs/webkit-music.md) for the full menu loop. Re-run the local limits test and check the archive and both routes after changing them. Do not provoke server limits on public URLs. Recompute the reviewed input manifests only after verifying any input change. Keep host-specific jobs, browser profiles, terminal logs, private input images and local archives out of commits.

Coordinate heavy suites, emulator use and quiet measurements with other active projects before starting. Keep long automated runs controllable with a local, untracked `./parity-job` supporting status, pause/stop, resume/start and check. Preserve completed results, leave paused work alone and retry interrupted cases only.

## Where to work

| Task | Files and evidence |
|---|---|
| Scoring, board generation, fire tiles or word rules | [src/engine.js](src/engine.js) coordinates serializable state with the translated routines via [native-board](src/native-board.js), [native-action](src/native-action.js) and [native-words](src/native-words.js). [docs/rules-evidence.md](docs/rules-evidence.md) links recovered behavior to the native program. Exercise changes with [tests/engine.test.js](tests/engine.test.js). |
| Mouse, touch, tile selection or layout | [src/main.js](src/main.js) connects browser events to the game. [src/selection.js](src/selection.js) dispatches through [native-input](src/native-input.js) and [src/layout.js](src/layout.js) maps board coordinates between landscape and portrait. [docs/selection-evidence.md](docs/selection-evidence.md) explains drag, backtrack and release behavior. |
| Artwork, animation or sound | [src/renderer.js](src/renderer.js) draws the scene, [src/native-animation.js](src/native-animation.js) follows the recovered sequences, and [src/audio.js](src/audio.js) plays cues. Runtime assets, text and dictionary live in [public/assets/](public/assets/). The import scripts in `scripts/` document how to recreate them. |
| Profiles and save compatibility | [src/storage.js](src/storage.js) handles local profiles, [src/backup.js](src/backup.js) portable backups and Classic site import, and [src/native-save.js](src/native-save.js) original save and registry interchange. Compare [the native format](docs/native-save-format.md) and the round-trip fixture in `tests/fixtures/` before changing serialized data. |
| Desktop or packaging | [electron/main.cjs](electron/main.cjs) starts the desktop window and [electron/preload.cjs](electron/preload.cjs) provides its browser bridge. [package.json](package.json) defines the build and package commands. [docs/builds.md](docs/builds.md) covers platform packages and diagnostics. |

## Build, run and check

From the project root with Node.js 22.12+ and npm:

```sh
npm ci
npm test
npm run dev
```

The checked-in Wasm supports tests and development. Production builds need Python 3.10+ and `tools/recomp/requirements.txt`. Run `npm run check:recomp` for byte reproducibility. Edit `tools/recomp/build.py` and the relevant host adapters, then regenerate with `npm run recompile`. Do not hand-edit `src/generated/bookworm.wasm` or `tools/recomp/bookworm-x86.json`. Recapture only from the verified private DLL and [Ghidra export](original-game-decompiled/README.md). Never bundle the raw analysis corpus.

Open the address Vite prints. The source checkout includes the runtime assets. Use `npm run build` followed by `npm run preview` to exercise a production web build, or `npm run desktop` for Electron. Edit `src/`, the source assets or shell files and regenerate `dist/`. Packaged downloads are written to `release/`. Keep older archives and versioned checksum manifests intact. See [the 2.1.2 release checks](docs/validation-2.1.2/README.md).

The live site keeps historical saves at `bookworm-nl-v1`. Its sibling `/bookwormdutch/classic/` uses `bookworm-nl-classic-v1`. Keep that directory intact when deploying a new web build. The recompiled site may read the Classic key but only writes its own key. Test automatic and manual transfers with `node --test tests/classic-import.test.js`.

For a focused check run, for example, `node --test tests/selection.test.js` or `node --test tests/native-save.test.js`. [docs/platform-validation.md](docs/platform-validation.md) records which browsers and devices were exercised. Keep [docs/parity.md](docs/parity.md) and this guide in step with changes to implementation, evidence and build commands.
