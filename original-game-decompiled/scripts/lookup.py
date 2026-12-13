#!/usr/bin/env python3
"""Look up an address/name or direct callers in the latest complete local export."""
import argparse
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def rows(path):
    with path.open() as f:
        return list(csv.DictReader(f, delimiter='\t'))

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('query')
    p.add_argument('--callers', action='store_true')
    p.add_argument('--export', type=Path, help='Use an explicit export instead of latest.json')
    args = p.parse_args()
    output = args.export or ROOT / json.loads((ROOT / 'latest.json').read_text())['export']
    try:
        address = int(args.query, 16)
    except ValueError:
        address = None
    found = []
    for row in rows(output / 'functions.tsv'):
        contains = address is not None and any(
            int(r.split('-')[0], 16) <= address <= int(r.split('-')[1], 16)
            for r in row['body_ranges'].split(';') if r)
        if contains or (address is None and args.query.lower() in row['name'].lower()):
            found.append(row)
    if not found:
        p.error('No recovered function matches; inspect the coverage gap ledgers.')
    for row in found:
        print(json.dumps(row, indent=2))
        if args.callers:
            for call in rows(output / 'calls.tsv'):
                if call['target'].lower() == row['address'].lower():
                    print(json.dumps(call))
        elif len(found) == 1:
            file = row['c_file'] if row['status'] == 'decompiled' else row['asm_file']
            print((output / file).read_text())

if __name__ == '__main__':
    main()
