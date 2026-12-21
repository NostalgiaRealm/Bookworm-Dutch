# Hosting Bookworm Dutch 2.1.0

Run `npm run dist:web` after the [public build setup](builds.md), or download the matching web ZIP and verify its SHA-256 against the release. Extract **all** of `Bookworm-Dutch-2.1.0-web.zip` at a document root or in a folder such as `bookwormdutch/`. The recompiled game uses `index.html` and `assets/`. The JavaScript game has its own `classic/index.html` and `classic/assets/`. The ZIP contains the contents of `dist/` plus the contents of `dist-classic/` in `classic/`. Keep case, both trailing slashes and all generated names. No application server or maintainer account is required.

Serve over HTTPS. Localhost is suitable for development. Opening the entry point with a file URL does not provide the required origin. Relative URLs work under either path. Both games must be on the same origin for automatic transfer. Existing recompiled saves remain under `bookworm-nl-v1`, Classic saves under `bookworm-nl-classic-v1`. A different domain, protocol, port, browser profile or native app needs a portable backup. Moving the URL on the same origin does not isolate a second copy.

## Server settings

Use ordinary static responses and return 404 on missing assets. Never route a missing asset to the HTML page. Use the server MIME table with these entries.

| Extensions | Content type |
| --- | --- |
| html, js, css | text/html, text/javascript or application/javascript, text/css respectively |
| wasm, bin, json | application/wasm, application/octet-stream, application/json |
| png, ico | image/png, image/x-icon |
| ogg, mp3 | audio/ogg, audio/mpeg |

No shared memory, COOP, COEP, CORS or service worker is needed. A restrictive content policy must allow same-origin scripts, Wasm compilation, same-origin fetch, blob images and audio, data images, inline styles and the small initial error handler. Do not send a server error document with a successful status. Support byte ranges for audio and legacy tabs, including correct Content-Range, Content-Length and 206 responses. A mismatched If-Range gets the whole current file with 200. Enable Last-Modified and strong ETags for static files. Serve the HTML with Cache-Control no-cache. Revalidate unversioned assets and only give long immutable cache lifetimes to content-addressed paths.

An nginx example for an existing TLS virtual host follows. Set the server root to the directory containing `bookwormdutch` and load the system MIME table in the http block. For a dedicated site at the domain root change the location to `/` and set root to the extracted folder.

```nginx
location /bookwormdutch/ {
    index index.html;
    try_files $uri $uri/ =404;
    etag on;
    add_header Cache-Control "no-cache";
}
```

Preserve existing security headers when adding a location. Check the effective MIME map, since some older installations omit Wasm. Keep nginx's normal range support. Compress JS, CSS and JSON where useful. The dictionary and metrics are already gzip-compressed inside the data bundle. PNG, Ogg and MP3 bytes are unchanged. The page consumes the data and graphics packs first, a single pack for the supported effects format on interaction, and music tracks as needed. Initial HTML, the style sheet, script and browser-managed icons are outside the in-game retry queue. A failed initial module or style sheet offers a reload. The game serializes asset requests and checks HTTP status, length and SHA-256 for production packs, music and Wasm in secure contexts. It pauses on 429 and 503, honors Retry-After up to 30 seconds per wait and otherwise waits 1, 2, 4, 8, 16 and 30 seconds. On exhaustion it offers a Dutch retry button and keeps the player's game in memory.

The local cold Chromium check counted **6 requests** to the playable title for the recompiled edition and **5** for Classic, compared with 188 and 187 on the preceding sites. Browser icon probes may add requests. A low rate limit slows loading. Raise the limit for the game's folder if needed. Run the [local refusal test](functional-parity.md) on your own staging copy only.

## Updating

Keep a separate backup. Compare the candidate with the existing tree, copy new content-addressed assets first and retain all files needed by open tabs. Never replace different bytes at the same supposedly immutable URL. Publish each HTML entry last with an atomic rename. Leave unchanged files untouched to preserve validators. Roll back by restoring both entry points from the backup, retaining both sets of assets until old tabs have expired. Verify both URLs with a clean profile, a returning profile and an already open game.

## Classic provenance

The v1.0.1 tag contains a built website. Serving it unmodified alongside the main site would mix saves. The independent historic copy is reproducible with the v1.0.1 web ZIP in `release/`, an empty destination and Python 3.

```sh
python3 scripts/reproduce-classic-101.py release/previous-classic
(cd release/previous-classic && sha256sum -c ../../classic-src/classic-101.sha256)
```

For 2.1.0 the Classic game uses the JavaScript engine, original selection logic, backup and main source from commit `d7326d87fde4d4bdb1e80249fd515d6dccb09492`. These four files are in `classic-src/` and checked by hash. Shared display and audio code, the loader and save protections are applied in a temporary build directory. Run `npm run dist:classic` to reproduce just this edition. The Classic entry never loads WebAssembly. Retain the original archives and tags unchanged.

The Classic web export gives changed icons and the loose manifest content-based filenames. The build preserves the old names on an existing server by leaving the older files in place. Do not copy the main site's manifest over the Classic version. Browsers without gzip stream support read the loose JSON files.
