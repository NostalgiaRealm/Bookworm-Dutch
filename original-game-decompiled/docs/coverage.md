# Whole-image coverage record

Verified on December 13, 2026 with Ghidra 12.1.4, x86 little-endian 32-bit Windows.
Input SHA-256: `e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27`.
Private result: `attempts/attempt-0002/export/`.

| Measure | Result |
| --- | ---: |
| Discovered nonexternal functions | 6,662 |
| Successful C pseudocode exports | 6,661 |
| Explicit failures, assembly retained | 1 |
| Decoded instructions | 279,865 |
| Strings | 1,974 |
| References | 91,655 |
| Executable bytes | 917,504 |
| Classified instruction bytes | 876,254 |
| Defined data bytes in executable regions | 4,573 |
| Unclassified executable bytes | 36,677 |
| Decoded instruction bytes outside functions | 5,812 |
| Computed control-flow sites | 4,634 |
| P-code origins outside executable memory | 0 |

All 126 retained Hopper procedure-entry observations are covered: 122 are exact
Ghidra entries and four are interior observations within a larger recovered
function. The private `hopper-coverage.json` records each match and evidence ID.
All exported products were independently rehashed against the attempt manifest.

The single failure is `004c453d` (`FUN_004c453d`), with Ghidra's “Overlapping input
varnodes” diagnostic on both attempts. Its exact bytes and assembly remain in
`assembly/004c453d.asm`; it is not represented as a successful decompilation.

Attempt 0001 is preserved as the initial automatic-analysis baseline (5,464
functions). Attempt 0002 adds auditable conservative discovery, recovering 1,198
additional boundaries and reducing orphan decoded bytes from 103,956 to 5,812.
The recovery ledger distinguishes prior observations and direct/code-pointer
references from aligned-block heuristics. Such candidate boundaries are not
proof of original source structure or runtime reachability.

The remaining gap ledgers deliberately retain undefined executable ranges,
indirect targets and analyzer diagnostics. Some unclassified bytes may be data
or padding; this record does not claim that every possible runtime path was
identified or that pseudocode can compile as original source. Both attempts
cover the entire supplied gameplay image, rather than a selected function list.
