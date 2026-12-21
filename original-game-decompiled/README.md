# Complete gameplay-image decompilation corpus

This research corpus analyzes the entire retained Dutch Bookworm gameplay
PE image with Ghidra. It is generated inspection pseudocode, not the developers'
original source and not a buildable C/C++ reconstruction. Version 2.0 uses the export to identify function entries during capture. The website and Electron load the resulting Wasm without the original image or analysis files.

The input is `inputs/Bookworm.runtime.dll`, SHA-256
`e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27`.
It was reconstructed from an authorized isolated Wine process after the original
game decrypted its code. The source installation was not changed. Writable data
can contain captured runtime values. `input-manifest.json` records that provenance
and the independent retained objdump listing in `reference/`.

## Generate and inspect

From the project root, using the existing `ghidra-headless` command:

```sh
python3 original-game-decompiled/scripts/run.py --input docs/Bookworm.runtime.dll
python3 original-game-decompiled/scripts/lookup.py 0x423520
python3 original-game-decompiled/scripts/lookup.py --callers 0x4233b0
```

`--ghidra /path/to/analyzeHeadless` selects an explicit launcher. Each run creates
a fresh numbered directory under `attempts/` and preserves earlier attempts.
The immutable input is checked before import and after export. Initial Ghidra
analysis completes before separate `-noanalysis` discovery and export passes. The
discovery pass retains a reason for each additional boundary: prior independently
observed Hopper entries, direct calls, decoded frame prologues, code pointers, or
an explicitly labeled aligned-block heuristic. It never clears existing bodies
or defined data. `scripts/prior-function-entries.tsv` preserves the 126 prior
entry observations and their evidence IDs; the raw snapshots remain private.
Every discovered
nonexternal function gets assembly and either decompiled C or an explicit failure
record. Decompilation uses 45 seconds per function, with a 180-second retry;
the limits can be changed through command-line options. The original game is not
executed by this workflow. No sibling repository or Wine prefix is modified.

`latest.json` identifies the latest verified complete export. Within that export:

| File | Purpose |
| --- | --- |
| `functions.tsv` | Searchable catalog with virtual entry addresses, signatures, body ranges, status and output paths |
| `functions/*.c` | Individual decompiled bodies with address/provenance headers |
| `assembly/*.asm` | Per-function instructions, exact bytes and virtual addresses |
| `full_decompilation.c` | Searchable combined decompilation of all successful functions |
| `failures.tsv`, `decompile_attempts.jsonl` | Explicit failures, warnings, retries and timing |
| `calls.tsv`, `references.tsv` | Direct/indirect call sites and recovered cross-references |
| `strings.tsv`, `symbols.tsv`, `imports.tsv`, `exports.tsv` | Recovered program data and interface catalogs |
| `memory.tsv` | Sections, permissions and initialized-memory hashes |
| `function_bodies.tsv`, `pcode_origins.tsv` | Body ranges and originating instruction addresses |
| `executable_undefined_ranges.tsv` | Executable-region bytes not classified as code or defined data |
| `instructions_outside_functions.tsv` | Decoded instructions outside recovered function bodies |
| `unresolved_control_flow.tsv`, `bookmarks.tsv` | Indirect-flow sites and analyzer diagnostics needing review |
| `summary.json` | Measured counts and coverage boundary |

Each attempt also keeps its analysis project, command records, logs and a
`manifest.json` with input/tooling identities and SHA-256 for every exported file.
The exporter is adapted from an existing local audited Ghidra export workflow;
`tooling-provenance.json` records the exact source and transformation.
`--reuse-attempt attempt-0001` clones an earlier verified project into a fresh
attempt; it never overwrites the original analysis. After the input copy has been
initialized, subsequent runs can omit `--input`.

## Verified local result

The December 13, 2026 export in `attempts/attempt-0002/` catalogs **6,662 functions**:
6,661 have C pseudocode, and `004c453d` has an explicit “Overlapping input varnodes”
decompiler failure after both attempts, with its assembly retained. All 126 prior
Hopper entry observations are covered, including observations inside a larger
Ghidra function. The corpus contains 279,865 decoded instructions, 1,974 strings,
and 91,655 references. See [the coverage record](docs/coverage.md).

The [reviewed export](reviewed/) includes the aggregate [pseudocode](reviewed/full_decompilation.c), [disassembly](reviewed/assembly.tsv), [function index](reviewed/functions.tsv), calls, references, coverage and failure ledgers. Per-function paths in the index refer to the full local research tree. Look up an address in the aggregate files for the corresponding public entry. The [inventory](reviewed/SHA256SUMS) can be checked with `node scripts/verify-inputs.mjs` from the repository root.

The 2.1.0 review retained 13 byte-identical aggregate text outputs and removed the absolute input path from the summary. The export can be reproduced from the matching local research results with `python3 original-game-decompiled/scripts/reviewed-export.py`. The process image contains writable runtime data. It, raw REA snapshots, workstation paths, original installation, analysis databases, private logs and duplicate per-function files stay outside the public release. Runtime builds do not need any of them.

## Coverage limits

The export traverses the whole analyzed image and every function Ghidra discovers;
it is not limited to previously queried gameplay routines. Explicit gap ledgers
remain part of the deliverable. Undecoded bytes may be padding, embedded data or
unrecognized code. Static function boundaries, types, no-return assumptions and
indirect targets can be wrong or incomplete; neither successful decompilation nor
an exhaustive catalog proves runtime reachability or 100% parity with the port.

Scope is this supplied gameplay image, including its linked engine/runtime code.
The encrypted wrapper, third-party Windows libraries, installer and game media
are not silently counted as decompiled modules. The research export is excluded from all playable packages.
