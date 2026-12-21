# Windows validation

## Version 2.1.0

The Windows ZIP started fullscreen on [native Windows x64](validation-2.1.0/desktop.md#native-windows-and-macos-results). AAI scored 120 points. After quitting and restarting, the same board returned and NEE brought the score to 240. The same ZIP passed [offline launches and restarts in fresh Wine prefixes](validation-2.1.0/desktop.md) without manual switches. See the [release checks](validation-2.1.0/README.md) for scope.

## Version 2.0.1

The extracted Windows x64 ZIP passed the [2.0.1 release checks](validation-2.0.1/README.md) under Wine 11.15 using the switches below. This version was tested under Wine only.

## Version 2.0.0

The Windows x64 ZIP passed CRC checks and matched the 72 files in the tested unpacked build. The game launched fullscreen in an isolated Wine 11.15 prefix with the compatibility switches below. The diagnostic passed Classic and Action gameplay, tutorial preferences, all four local score tables, pause, backup and restore, native file interchange, level completion and game over. It round-tripped the 20,695-byte native save exactly. The local report is `desktop-smoke-windows-wine2-release.json`. This version was tested under Wine only.

## Version 1.0.1

The version 1.0.1 Windows x86-64 package contains the same web bundle and Electron main/preload files as Linux. The archived executable has the Bookworm name, version and Lex icon. Subsequent builds use the original B tile icon from `public/assets/icon.ico`. It is an unsigned Windows 10+ PE32+ application. Extract the complete release ZIP before starting `Bookworm Dutch.exe`.

Native Windows was not available on this Linux workstation. The October 2026 validation used an isolated Wine 11.15 prefix and the opt-in compatibility path. The final released `release/win-unpacked/Bookworm Dutch.exe` passed the same gameplay, fullscreen, persistence, backup, native-file import/export and book-screen diagnostic as Linux. The successful report is `desktop-smoke-windows-wine11.15.json`; its `testedExecutable` and `compatibilityFlags` identify the tested build and invocation. This is Windows-compatible execution under Wine, not a native Windows test.

Earlier Wine 11.0 and 11.15 attempts stalled before the game loaded. A minimal Electron control isolated the problem: a `data:` page loaded, while navigation through `protocol.handle()` stalled before invoking the custom-scheme callback. The older file-protocol loader worked. The `--bookworm-wine-protocol` switch uses that loader with the same restricted local asset directory and GET/HEAD-only access. The normal application still uses the current `protocol.handle()` implementation, context isolation and sandboxing.

The working Wine invocation uses additional Chromium compatibility switches:

```sh
WINEPREFIX=/path/to/separate/bookworm-port-prefix \
  /path/to/wine-11.15/bin/wine 'Bookworm Dutch.exe' \
  --bookworm-wine-protocol --enable-features=NetworkServiceInProcess2 \
  --disable-direct-composition --disable-gpu --no-sandbox
```

These switches are only for Wine compatibility. The normal Windows or Linux launch does not disable its sandbox or graphics acceleration. The native Linux build is the straightforward option on Linux.

For the native Windows diagnostic from a source checkout with Node.js installed and the release extracted under `release\win-unpacked`:

```bat
set BOOKWORM_SMOKE_EXECUTABLE=%CD%\release\win-unpacked\Bookworm Dutch.exe
npm run test:desktop
```

The diagnostic creates temporary saves, imports a bundled test fixture, and captures downloaded test backups inside that temporary directory. It never reads or modifies the original game's Wine prefix. Reports and screenshots are copied to `docs/`.
