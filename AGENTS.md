# Bookworm Deluxe — Nederlands

This is the Dutch Classic and Action word game for the browser and Electron on Windows and Linux. The game rules and interaction are reconstructed in JavaScript. The canvas renderer uses imported original artwork and fonts, and word lookup uses the Dutch dictionary shipped with the project. Local profiles hold progress and four high-score tables. The online score service was intentionally excluded.

## Where to work

| Task | Files and evidence |
|---|---|
| Scoring, board generation, fire tiles or word rules | [src/engine.js](src/engine.js) owns game state and rules. [docs/rules-evidence.md](docs/rules-evidence.md) links recovered behavior to the native program. Exercise changes with [tests/engine.test.js](tests/engine.test.js). |
| Mouse, touch, tile selection or layout | [src/main.js](src/main.js) connects browser events to the game. [src/selection.js](src/selection.js) handles selection and [src/layout.js](src/layout.js) maps board coordinates between landscape and portrait. [docs/selection-evidence.md](docs/selection-evidence.md) explains drag, backtrack and release behavior. |
| Artwork, animation or sound | [src/renderer.js](src/renderer.js) draws the scene, [src/native-animation.js](src/native-animation.js) follows the recovered sequences, and [src/audio.js](src/audio.js) plays cues. Runtime assets, text and dictionary live in [public/assets/](public/assets/). The import scripts in `scripts/` document how to recreate them. |
| Profiles and save compatibility | [src/storage.js](src/storage.js) handles local profiles, [src/backup.js](src/backup.js) portable backups, and [src/native-save.js](src/native-save.js) original save and registry interchange. Compare [the native format](docs/native-save-format.md) and the round-trip fixture in `tests/fixtures/` before changing serialized data. |
| Desktop or packaging | [electron/main.cjs](electron/main.cjs) starts the desktop window and [electron/preload.cjs](electron/preload.cjs) provides its browser bridge. [package.json](package.json) defines the build and package commands. [docs/builds.md](docs/builds.md) covers platform packages and diagnostics. |

## Build, run and check

From the project root with Node.js 22.12+ and npm:

```sh
npm ci
npm test
npm run dev
```

Open the address Vite prints. The source checkout includes the runtime assets. Use `npm run build` followed by `npm run preview` to exercise a production web build, or `npm run desktop` for Electron. Edit `src/`, the source assets or shell files and regenerate `dist/`. Packaged downloads are written to `release/`; the README records which fixes landed after the published 1.0.1 packages.

For a focused check run, for example, `node --test tests/selection.test.js` or `node --test tests/native-save.test.js`. [docs/platform-validation.md](docs/platform-validation.md) records which browsers and devices were exercised. Keep [docs/parity.md](docs/parity.md) and this guide in step with changes to implementation, evidence and build commands.
