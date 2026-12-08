#!/usr/bin/env python3
"""Decode the original Dutch prefix-compressed dictionary without executing it."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import unicodedata


def normalize(word):
    return ''.join(c for c in unicodedata.normalize('NFD', word.upper()) if not unicodedata.combining(c))


def decode(text):
    previous, prefix = '', 0
    for line in text.splitlines():
        if not line:
            continue
        match = re.fullmatch(r'(\d+)?(.*)', line)
        if match[1] is not None:
            prefix = int(match[1])
        if prefix > len(previous):
            raise ValueError(f'Prefix {prefix} exceeds previous word {previous!r}')
        previous = previous[:prefix] + match[2]
        yield previous


def extract(source, destination):
    raw = (source / 'data/wordlist.txt').read_bytes()
    words = list(decode(raw.decode('cp1252')))
    normal = sorted(set(normalize(word) for word in words))
    playable = [word for word in normal if re.fullmatch('[A-Z]{3,12}', word)]
    bonus = sorted(set(normalize(word) for word in (source / 'data/bonus_word_dictionary.txt').read_text('cp1252').splitlines() if word))
    result = {'language': 'nl-NL', 'sourceWords': len(words), 'sourceSha256': hashlib.sha256(raw).hexdigest(),
              'words': playable, 'bonusWords': bonus, 'hasDefinitions': False}
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(words):,} original words; {len(playable):,} distinct normalized playable words; {len(bonus):,} bonus words')
    return result

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    extract(args.source, args.destination)
