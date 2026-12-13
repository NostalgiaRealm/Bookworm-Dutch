#!/usr/bin/env python3
"""Analyze and export the complete retained Bookworm gameplay image locally.

Each invocation creates a new attempt; existing analyses and exports are preserved.
Corpus files are written below original-game-decompiled. No original program runs.
"""
from pathlib import Path
import argparse
import csv
import datetime
import hashlib
import json
import os
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_SHA256 = 'e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27'

def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for data in iter(lambda: f.read(1024 * 1024), b''):
            h.update(data)
    return h.hexdigest()

def write(path, value):
    path.write_text(json.dumps(value, indent=2) + '\n')

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ghidra', default=shutil.which('ghidra-headless'))
    parser.add_argument('--analysis-timeout', type=int, default=1200)
    parser.add_argument('--function-timeout', type=int, default=45)
    parser.add_argument('--retry-timeout', type=int, default=180)
    parser.add_argument('--reuse-attempt', help='Clone this corpus\'s verified earlier project, e.g. attempt-0001')
    parser.add_argument('--input', type=Path, help='Initialize the private input copy from the matching retained gameplay PE')
    args = parser.parse_args()
    if not args.ghidra:
        parser.error('ghidra-headless is required; alternatively use --ghidra /path/to/analyzeHeadless')
    if args.input:
        if sha(args.input) != EXPECTED_SHA256:
            parser.error('--input does not match the retained gameplay image SHA-256')
        destination = ROOT / 'inputs/Bookworm.runtime.dll'
        destination.parent.mkdir(exist_ok=True)
        if destination.exists():
            assert sha(destination) == EXPECTED_SHA256, 'Existing immutable input hash mismatch'
        else:
            shutil.copyfile(args.input, destination)
        if not (ROOT / 'input-manifest.json').exists():
            write(ROOT / 'input-manifest.json', {
                'schema': 1, 'module': 'bookworm-runtime',
                'input': 'inputs/Bookworm.runtime.dll', 'sha256': EXPECTED_SHA256,
                'bytes': destination.stat().st_size,
                'provenance': 'Retained reconstructed runtime gameplay PE. See README.md.',
                'scope': 'Entire retained gameplay image; excludes wrapper, Windows libraries, installer and media.'})
    if not (ROOT / 'input-manifest.json').exists():
        parser.error('Supply --input /path/to/Bookworm.runtime.dll to initialize this local corpus')
    input_info = json.loads((ROOT / 'input-manifest.json').read_text())
    source = ROOT / input_info['input']
    assert sha(source) == input_info['sha256'], 'Immutable input hash mismatch'
    number = 1
    while (ROOT / 'attempts' / f'attempt-{number:04d}').exists():
        number += 1
    attempt = ROOT / 'attempts' / f'attempt-{number:04d}'
    project = attempt / 'project'
    project.mkdir(parents=True)
    started = datetime.datetime.now(datetime.timezone.utc).isoformat()
    env = dict(os.environ, GHIDRA_HEADLESS_MAXMEM='4G')
    commands = []

    def run(label, command):
        record = {'phase': label, 'command': command, 'log': f'{label}.log'}
        commands.append(record)
        write(attempt / 'commands.json', commands)
        print(f'{label}: {attempt}', flush=True)
        with (attempt / f'{label}.log').open('w') as log:
            result = subprocess.run(command, stdout=log, stderr=subprocess.STDOUT, env=env)
        record['returncode'] = result.returncode
        write(attempt / 'commands.json', commands)
        if result.returncode:
            raise RuntimeError(f'{label} failed; see {attempt / record["log"]}')

    if args.reuse_attempt:
        old = (ROOT / 'attempts' / args.reuse_attempt).resolve()
        if not old.is_relative_to((ROOT / 'attempts').resolve()) or old == attempt:
            parser.error('--reuse-attempt must name an earlier local attempt')
        previous = json.loads((old / 'manifest.json').read_text())
        assert previous['input']['sha256'] == sha(source)
        shutil.copytree(old / 'project', project, dirs_exist_ok=True)
        write(attempt / 'reused-project.json', {'source': str(old.relative_to(ROOT)), 'input_sha256': sha(source)})
    else:
        run('analysis', [args.ghidra, str(project), 'Bookworm', '-import', str(source),
                        '-analysisTimeoutPerFile', str(args.analysis_timeout), '-max-cpu', '2'])
    run('discovery', [args.ghidra, str(project), 'Bookworm', '-process', source.name,
          '-noanalysis', '-scriptPath', str(ROOT / 'scripts'), '-max-cpu', '2',
          '-postScript', 'RecoverBookwormFunctions.java', str(attempt / 'function-recovery.tsv'),
          str(ROOT / 'scripts/prior-function-entries.tsv')])
    output = attempt / 'export'
    run('export', [args.ghidra, str(project), 'Bookworm', '-process', source.name,
                  '-noanalysis', '-scriptPath', str(ROOT / 'scripts'), '-max-cpu', '2',
                  '-postScript', 'ExportAuditedModule.java', str(output), 'bookworm-runtime',
                  input_info['sha256'], str(args.function_timeout), str(args.retry_timeout)])
    summary = json.loads((output / 'summary.json').read_text())
    assert summary['export_complete'] and summary['input_sha256'] == sha(source)
    with (output / 'functions.tsv').open() as f:
        rows = list(csv.DictReader(f, delimiter='\t'))
    assert len(rows) == summary['functions']
    assert sum(r['status'] == 'decompiled' for r in rows) == summary['decompiled']
    assert sum(r['status'] == 'failed' for r in rows) == summary['failed']
    for row in rows:
        assert (output / row['asm_file']).is_file()
        assert row['status'] == 'failed' or (output / row['c_file']).is_file()
    products = [{'path': str(p.relative_to(attempt)), 'bytes': p.stat().st_size, 'sha256': sha(p)}
                for p in sorted(output.rglob('*')) if p.is_file()]
    write(attempt / 'manifest.json', {'schema': 1, 'started_utc': started,
          'completed_utc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
          'input': input_info, 'summary': summary,
          'scripts': [{'path': str(p.relative_to(ROOT)), 'sha256': sha(p)}
                      for p in sorted((ROOT / 'scripts').glob('*')) if p.is_file()],
          'outputs': products, 'verification': 'Catalog counts and every function body/status checked; SHA-256 recorded for all exports.'})
    write(ROOT / 'latest.json', {'attempt': str(attempt.relative_to(ROOT)),
          'export': str(output.relative_to(ROOT)), 'manifest': str((attempt / 'manifest.json').relative_to(ROOT)),
          'summary': summary})
    print(json.dumps(summary, indent=2), flush=True)

if __name__ == '__main__':
    main()
