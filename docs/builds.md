# Web and desktop builds for 2.0.0

Use Node.js 22.12 or later (Node.js 24 LTS is recommended) and npm. Dependencies are pinned in `package-lock.json`.

Run these commands from the 2.0.0 project folder. The source includes `public/assets/`, so the original installation and asset conversion tools are not needed for normal development or builds. Raw REA snapshots, the reconstructed native DLL, and workstation captures remain local research material.

```sh
npm ci
npm test
npm run dev
```

The development server and unit tests use the included `src/generated/bookworm.wasm`. Every production build, including `desktop` and `dist:*`, first recompiles the recorded x86 instructions. For those commands, install Python 3.10+ and the pinned Capstone bindings. On Linux, run the following in the same terminal as the build.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/recomp/requirements.txt
npm run check:recomp
```

On Windows in PowerShell, use the following commands.

```powershell
py -3 -m venv .venv
$env:BOOKWORM_PYTHON = (Resolve-Path .venv/Scripts/python.exe).Path
& $env:BOOKWORM_PYTHON -m pip install -r tools/recomp/requirements.txt
npm run check:recomp
```

An existing Python environment with Capstone 5.0.7 also works. Set `BOOKWORM_PYTHON` to select an interpreter explicitly. `npm run recompile` regenerates only the gameplay module. `npm run check:recomp` compares a fresh translation to the included bytes. See [recompilation](recompilation.md) for changing the native inputs.

The development URL is printed in the terminal. To build the website, run `npm run build` and upload the contents of `dist/` to an HTTP(S) static website. A subdirectory works because generated URLs are relative. `npm run preview` serves the production website locally. Opening `index.html` directly with a `file:` URL is not supported. No game server or account is required.

`npm run dist:web` creates `release/Bookworm-Dutch-2.0.0-web.zip`, ready to extract into a static website's document directory.

Desktop commands:

```sh
npm run desktop
npm run dist:linux
npm run dist:win
```

`desktop` builds and starts the current platform's Electron app. Linux output is an x86-64 AppImage and a `tar.gz` archive with an executable directory. Windows output is an x86-64 ZIP: extract the whole archive and start `Bookworm Dutch.exe`. Build outputs are in `release/`. `npm run dist:win:portable` can additionally produce a single portable Windows executable; cross-building that target on Linux requires Wine and electron-builder's downloaded NSIS tools. Builds are unsigned. No signing certificate or publishing account is configured.

Download versioned packages from [GitHub Releases](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases) or [GitLab Releases](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases). They contain the complete runtime and need no Node.js, npm, Wine, or development server to play. The 2.0.0 packages include WebAssembly. Versions 1.0.0 and 1.0.1 preserve the JavaScript implementation. Compare downloaded files with the [2.0.0 checksums](validation-2.0.0/SHA256SUMS).

With a local Linux AppImage or unpacked build in `release/`, run `./play.sh`. On Windows, launch `Bookworm Dutch.exe` from the extracted ZIP; `Play.cmd` also finds a locally built executable under `release/win-unpacked/` or a portable executable under `release/`.

Linux: make the AppImage executable (`chmod +x Bookworm-Dutch-2.0.0-linux-x86_64.AppImage`) and launch it. If FUSE is unavailable, run the AppImage with `--appimage-extract-and-run`, or use the `tar.gz` version. The archive's `bookworm-dutch` executable must remain beside its included libraries and `resources/` directory.

After a build, `npm run test:desktop` launches the real desktop app with separate temporary save data, creates a profile, enters a valid word, verifies saved progress after a page reload, decodes original art/audio, and checks F11 and Escape. Local reports and screenshots are saved as `docs/desktop-smoke-<platform>.json` and `.png`; they are not included in the public source archive. A graphical desktop is required (or use `xvfb-run -a npm run test:desktop` on Linux). Set `BOOKWORM_SMOKE_EXECUTABLE` to an unpacked app's absolute executable path to test a packaged build instead. The diagnostic is enabled only by the explicit `--bookworm-smoke-report=<file>` command-line switch; normal app launches use your regular saves. `node scripts/verify-release.mjs` validates the final release archives against the unpacked apps and website, checks identical ASAR contents, reruns the unit suite, and writes the local checksum manifest/build report after all platform diagnostics have passed. `npm run test:desktop:protocol` additionally checks the private asset protocol and preload through Chromium's debugging interface.

The desktop window starts in fullscreen. F11 toggles fullscreen; Escape opens or closes the game's pause/options screen. Browser fullscreen requires a user gesture, so use the game's fullscreen control. Browsers can always exit fullscreen with Escape. Settings, high scores and saved progress use local browser storage; desktop data is retained in the `Bookworm Dutch` directory under the operating system's application-data directory. A website's storage is independent of desktop storage and other website origins.

The desktop preload exposes only `window.desktop.isDesktop`, `.platform`, `.setFullscreen(boolean)`, `.isFullscreen()`, `.quit()`, and `.onFullscreenChange(callback)` (which returns an unsubscribe function). Promise-returning operations use validated IPC. Node.js is disabled in the page; context isolation and renderer sandboxing are enabled. Bundled content uses the private `app://bookworm` origin. HTTP(S) links open in the system browser.

Build reference: [electron-builder multiplatform builds](https://www.electron.build/docs/features/multi-platform-build/) and [Electron BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window/).

## Verify and package version 2.0.0

The updated icon files are included in `public/assets/`. To regenerate them from the original artwork, use `python3 scripts/import-assets.py --icons-only` with Pillow installed.

To check the source and build all distributions, run the following from the project folder after `npm ci`.

```sh
npm test
npm run test:pointer
npm run dist:all
```

`test:pointer` runs the game from source in Chromium using a temporary profile. On headless Linux, use `xvfb-run -a npm run test:pointer`. The report is saved in `docs/pointer-validation.json`.

For nginx, use `npm run build` in place of `npm run dist:all` and copy the website files listed in the [deployment instructions](../NGINX-FILES.md). For a single distribution archive, use `npm run dist:web`, `npm run dist:linux` or `npm run dist:win`.
