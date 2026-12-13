# Executed Action update fragments

`src/native-action.js` marshals board data into the WebAssembly translation of
four bounded regions of original `FUN_004256f0`. It does not replace these
regions with JavaScript countdown, weighted-choice or ignition formulas.
The build decodes original instructions from the runtime image identified in
the corpus README. The only synthetic boundary code returns the destination
address when control leaves a region; it is outside the preserved fragment.

| Entry | Exit addresses, before executing the destination | Inputs and observable result |
| --- | --- | --- |
| `004258cd` | `0042590a`, `0042598c` | ESI=Board, EBX=10. Native mode/bottom-danger/update-counter checks; returns first exit when a warning should display, otherwise optionally restores the warning counter to ten. |
| `00425956` | `0042595e`, `0042598c` | ESI=Board. Original warning-counter decrement and signed negative branch, after the host records the displayed value. |
| `00425b26` | `00425c4b` | ESI=Board, EAX=Board state. Original cycle decrement, reload to 1000, native MT call and seven-column weighted retry. Stack+20/+21 expose refresh/burn flags, tile+bc records the chosen marker. |
| `00425f12` | `00425f5c`, `004261c3` | ESI=Board, EDI=marked tile. Original strict countdown<666 test and ignition field writes. |

The adapter supplies Board+4c (widget update count), +5c (App), +6c (MT state),
+190 (board state), +3a8 (cycle countdown), +3ac (bottom warning counter) and
+3c0 (Lex). App+11c4 contains mode, App+1188+ASCII*4 contains the imported letter
frequencies, and Lex+c5 contains the previous danger flag. Native tile fields
used here are +a4 (letter), +bc (pending), +e8 (type), +ec (heat), plus the
ignition writes to +a5, +e0 and +d8.

The original rectangular 7x8 grid has empty row-zero cells in even columns.
The adapter converts the port's occupied-cell, column-major board into that
layout. Pending fire is marshalled by tile identity so that collapse can move
the tile without moving its marker to another letter.

Each call corresponds to one active 10 ms native update. A cycle reloads to 1000;
the pending tile ignites after 335 more updates because 666 is excluded. Bottom
warnings are emitted on update counts divisible by 100, displaying the old
counter before its decrement. When danger is absent the native reset only
raises values below 10. The weighted retry consumes one MT result and retains
the same subtraction remainder across rejected reward tiles. A pending tile's
reward type is not rechecked at ignition.

Five focused tests execute these fragments, including exact threshold edges,
warning-zero behavior, mode/state guards, identity and reward conversion, and
the one-draw weighted retry. Existing Action integration tests use actual MT
seed fixtures instead of overriding a JavaScript random-choice function.

This boundary deliberately excludes UI/audio calls, particle construction,
burn/collapse, full widget state transitions and their surrounding update code.
In particular, it does not claim that visual-effect RNG consumption or the
entire native Update routine now runs through this module. The complete local
assembly and decompilation remain available to extend that boundary with
separate evidence.
