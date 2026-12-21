"""Reproduce the audited text subset without distributing process dumps."""
from pathlib import Path
from hashlib import sha256
import re
import json

root = Path(__file__).resolve().parents[1]
src = root/'attempts/attempt-0002/export'
dst = root/'reviewed'
dst.mkdir(exist_ok=True)
names = '''assembly.tsv calls.tsv decompile_attempts.jsonl executable_defined_data_ranges.tsv
executable_instruction_ranges.tsv executable_undefined_ranges.tsv failures.tsv full_decompilation.c
function_bodies.tsv functions.tsv instructions_outside_functions.tsv references.tsv
unresolved_control_flow.tsv'''.split()
info = json.loads((src/'summary.json').read_text())
assert info['input_sha256'] == 'e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27'
assert (info['decompiled'], info['failed']) == (6661, 1)
del info['program_source_path']
rows = []
for name in sorted(names + ['summary.json']):
    data = (json.dumps(info,indent=2)+'\n').encode() if name == 'summary.json' else (src/name).read_bytes()
    if re.search(rb'/home/|[A-Za-z]:\\|/users/|private key|password=|wineprefix|authorization:|bearer ', data, re.I):
        raise SystemExit('Inspect private fields in '+name)
    file = dst/name
    file.write_bytes(data)
    if name != 'summary.json':
        assert file.read_bytes() == (src/name).read_bytes()
    rows.append(sha256(data).hexdigest()+'  '+file.relative_to(root.parent).as_posix())
(dst/'SHA256SUMS').write_text('\n'.join(rows)+'\n')
