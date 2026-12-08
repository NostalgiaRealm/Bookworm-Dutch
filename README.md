# Bookworm Dutch 1.0.0 — archived packaged application

This tag preserves the application files shipped in the existing
`Bookworm-Dutch-1.0.0-win-x64.zip`, extracted from `resources/app.asar`.
The packaged `dist/`, `electron/` and `package.json` files are unchanged.
Every one of the 374 files under `dist/` was verified byte-for-byte against
`Bookworm-Dutch-1.0.0-web.zip` before this snapshot was committed.
No build was performed to create this tag.

This is a packaged-application snapshot, not the original development checkout.
The package metadata is preserved as shipped; development sources, build scripts,
lockfiles and tests were not in the application archive and are not reconstructed
here. The Git commit records this archive import, not an original release date or
an assertion about the authorship of the shipped files.

To host this archived website, serve all contents of `dist/` over HTTP(S).
For the archived Windows or Linux desktop application, use the matching release
download and retain its bundled runtime. Native executables and Electron runtime
binaries are not included in this Git snapshot.

`SHA256SUMS` records the SHA-256 hashes of all four existing downloads for this
version. They were checked against the retained release checksum manifest.
The extracted `app.asar` SHA-256 is
`805f0620b33e0369f8c9f77b27efcdc76efdbe5a2a4d4b43b86ce659d902fce4`.

The original graphics, music, sounds and Dutch dictionary remain in the packaged
website. Its unchanged asset manifest includes the original local installation
path as provenance. No profiles, user saves, REA evidence bundles or unrelated
local files were added. Existing copyright and permission terms still apply.
