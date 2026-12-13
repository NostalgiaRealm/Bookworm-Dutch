// Pick a Python with the pinned Capstone bindings, including on Windows.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const options = {cwd:root,encoding:'utf8'};
const candidates = process.env.BOOKWORM_PYTHON ? [[process.env.BOOKWORM_PYTHON]] :
  [['python3'],['python'],['py','-3'],['re-python']];
const python = candidates.find(([command,...args]) =>
  spawnSync(command, [...args,'-c','import capstone; assert capstone.__version__ == "5.0.7"'],options).status===0);
if (!python) {
  console.error('Install Python 3 and run python -m pip install -r tools/recomp/requirements.txt. BOOKWORM_PYTHON can select the interpreter.');
  process.exit(1);
}
const [command,...args] = python;
const result = spawnSync(command,[...args,'tools/recomp/build.py',...process.argv.slice(2)],{...options,stdio:'inherit'});
if (result.status!==0) process.exit(result.status ?? 1);
new WebAssembly.Module(readFileSync(new URL('../src/generated/bookworm.wasm',import.meta.url)));
