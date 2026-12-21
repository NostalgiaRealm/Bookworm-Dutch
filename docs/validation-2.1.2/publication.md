# Bookworm Dutch 2.1.2 publication

[GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.1.2) and [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.1.2) published the release on 21 December 2026. Both latest-release endpoints returned 2.1.2 and the expected release notes. The annotated tag `v2.1.2` has object ID `707b71b627f5fbfeffd5347733f912d691ce3dd5` and resolves to `e1e0f2d800beeea821a76f4ca51cabc50ab97fdf` on both hosts.

## Packages

The [public download checks](downloads.json) fetched six packages and the [checksum manifest](SHA256SUMS) from each release without authentication. All 14 files matched the corresponding local byte counts and SHA-256 digests. The [desktop report](desktop.md) covers the native ZIPs, Linux and Wine.

## Source verification

Fresh anonymous GitHub and GitLab clones of the tag had identical SHA-256 inventories. Each host's independently downloaded source tarball matched all 686 tracked files. Both copies passed the input check for 371 runtime files, four archived Classic sources and 14 reviewed research outputs.

Both checkouts were outside the working repository. Each ran the commands below with the [documented build tools](../builds.md) and regular dependency caches.

```sh
npm ci --no-fund --no-audit --prefer-offline
node scripts/verify-inputs.mjs
npm run check:recomp
npm test
npm run dist:all
npm run verify:release
```

All 130 tests passed in each checkout. Both rebuilt all six packages. The two public builds reproduced every web file in the release and the same desktop application archive. Outer archive metadata can differ. The tagged sources stayed clean.

A local HTTPS server served each rebuilt ZIP on its own origin. Headless Chromium created a player, scored, saved, closed and started again with the same profile. The check compared the board before playing another word, verified activity in music and effects and rejected external requests.

The first windowed Chromium process stalled before creating its profile. We stopped it and ran the complete check in headless Chromium with Web Audio signal detection. Both [windowed Chromium runs](chromium.json) against the identical release export passed with media playback.

| Source | Edition | First word and score | Word and score after restart |
| --- | --- | --- | --- |
| GitHub | Recompiled | AAI, 120 | DAN, 270 |
| GitHub | Classic | NEE, 120 | ION, 240 |
| GitLab | Recompiled | OEI, 120 | NET, 270 |
| GitLab | Classic | INS, 150 | NET, 300 |

## Website

[Recompiled](https://games.nostalgiarealm.com/bookwormdutch/) and [Classic](https://games.nostalgiarealm.com/bookwormdutch/classic/) switched at 13:40 UTC. A copy of the previous website is under `bw212-20261221-133241/before` in the host backup directory. All 753 files matched the web ZIP. External checks covered the two entry pages including the server's social metadata, the scripts, styles, icons, packs, Wasm and the old scripts still needed by running tabs. The [live upgrade](live.json) passed seven cases and both sites passed [WebKit music checks](music.json) and [mouse and touch sound checks](sound.json).

The [Ready to Play](https://www.nostalgiarealm.com/ready-to-play/) screenshot and both game links were checked after deployment. The game links returned the verified 2.1.2 HTML. The separate WordPress version label showed 2.1.1 at the time of this check.
