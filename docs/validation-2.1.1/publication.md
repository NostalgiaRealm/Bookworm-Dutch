# Bookworm Dutch 2.1.1 publication

[GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.1.1) and [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.1.1) published the release on 21 December 2026. Both latest-release endpoints returned 2.1.1 and the expected release notes. The annotated tag `v2.1.1` has object ID `a89954ac86b4a078f1eafbc5e18067d0b0a46e29` and resolves to `50c4c39fe20b2a11aeb4ad8b476b9fe52fff1ea7` on both hosts.

## Packages

The [public download checks](downloads.json) fetched six packages and the [checksum manifest](SHA256SUMS) from each release without authentication. All 14 files matched the corresponding local byte counts and SHA-256 digests. The [desktop report](desktop.md) covers the native ZIPs, Linux and Wine. It includes a comparison of the sound output on Linux with 2.1.0.

## Source verification

Fresh anonymous GitHub and GitLab clones of the tag had identical SHA-256 inventories. Each host's independently downloaded source tarball matched all 663 tracked files. Both copies passed the input check for 371 runtime files, four archived Classic sources and 14 reviewed research outputs.

Both checkouts were outside the working repository. Each ran the commands below with the [documented build tools](../builds.md) and regular dependency caches.

```sh
npm ci --no-fund --no-audit --prefer-offline
node scripts/verify-inputs.mjs
npm run check:recomp
npm test
npm run dist:all
npm run verify:release
```

All 120 tests passed in each checkout. Both rebuilt all six packages. The two public builds reproduced every web file in the release and the same desktop application archive. Outer archive metadata can differ. The tagged sources stayed clean.

A local HTTPS server served each rebuilt ZIP on its own origin. Chromium created a player, scored, saved, closed and started again with the same profile. The check compared the board before playing another word, verified activity in music and effects and rejected external requests.

| Source | Edition | First word and score | Word and score after restart |
| --- | --- | --- | --- |
| GitHub | Recompiled | OIR, 150 | ASE, 300 |
| GitHub | Classic | NEE, 120 | ROE, 270 |
| GitLab | Recompiled | OEI, 120 | REE, 270 |
| GitLab | Classic | ION, 120 | NAR, 270 |

## Website

[Recompiled](https://games.nostalgiarealm.com/bookwormdutch/) and [Classic](https://games.nostalgiarealm.com/bookwormdutch/classic/) switched at 12:34 UTC. A copy of the previous website is under `bw211-20261221-123157/before` in the host backup directory. All 753 files matched the web ZIP. External checks covered the two entry pages including the server's social metadata, the scripts, styles, icons, packs, Wasm and the old scripts still needed by running tabs. The [live upgrade](live.json) passed seven cases and both sites passed [mouse and touch sound checks](sound.json).

The [Ready to Play](https://www.nostalgiarealm.com/ready-to-play/) screenshot and both game links were checked after deployment. The game links returned the verified 2.1.1 HTML. The separate WordPress version label showed 2.1.0 at the time of this check.
