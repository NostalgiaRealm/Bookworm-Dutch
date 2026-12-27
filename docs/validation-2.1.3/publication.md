# Bookworm Dutch 2.1.3 publication

[GitHub](https://github.com/NostalgiaRealm/Bookworm-Dutch/releases/tag/v2.1.3) and [GitLab](https://gitlab.com/Nostalgia_Realm/Bookworm-Dutch/-/releases/v2.1.3) published the release on 27 December 2026. The annotated tag `v2.1.3` has object ID `dc29082a023b1f2d6a466523d56c459fc6a6e8a2` and resolves to `3293dd9ee2756dc0514e739e9931cf11293fbd31` on both hosts.

## Packages

Six packages and the [checksum manifest](SHA256SUMS) were downloaded from each release without signing in. All 14 files matched the local sizes and SHA-256 digests.

Each package below started with an empty profile, created a player, opened a board, closed and started again with the same player and board. Sound was recorded.

| Package | Result |
| --- | --- |
| Linux tar.gz | Passed |
| Linux AppImage | Passed |
| Windows ZIP under Wine 11.23 (Staging), fresh prefix | Failed once, then passed unchanged in a new prefix |

In the failed Wine run the title screen was still showing after the restart when the test took its picture of the menu. The saved board was restored exactly. The computer was busy, so the click was probably handled late, but the cause was not proven.

Not tested: native Windows and the macOS packages beyond their archive and signature checks. The tagged source was not rebuilt from a public clone for this release.

## Website

[Recompiled](https://games.nostalgiarealm.com/bookwormdutch/) and [Classic](https://games.nostalgiarealm.com/bookwormdutch/classic/) switched at 11:04 UTC. A copy of the previous website is under `bw213-20261227-110207/before` in the host backup directory. The website files matched the web ZIP, and the scripts of 2.1.2 are kept for tabs that were still open.

The [local rehearsal](staging.json) and the [live upgrade from 2.1.2](live.json) passed the same seven cases in Chromium: a returning player, an open tab and a new player in both editions, and the import of an older save in Classic.

The [Ready to Play](https://www.nostalgiarealm.com/ready-to-play/) screenshot, both game links and both source links were checked signed out after the switch. The text on the card still named version 2.1.2.
