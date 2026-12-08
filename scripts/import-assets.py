#!/usr/bin/env python3
"""Reproduce the browser asset bundle from an authorized Bookworm installation.

Requires Python 3, Pillow, and ffmpeg/ffprobe compiled with libopenmpt, Vorbis, and libmp3lame.
No original executable is run or altered. Color + underscore opacity files are
combined using the SexyApp image convention. Mask-only images become white RGBA
sprites, which Canvas can tint using source-in compositing.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import ast
import hashlib
import io
import json
import re
import shutil
import struct
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image, ImageDraw

PROJECT = Path(__file__).resolve().parents[1]
MUSIC = [
    ('classic', 0, 200.08, True),
    ('menu', 1, 87.06, False),
    ('action', 2, 83.68, True),
    ('classic-danger', 3, 15.36, True),
    ('scores', 4, 26.22, True),
    ('action-gameover', 5, 7.8, False),
    ('classic-gameover', 6, 7.96, False),
    ('action-danger', 7, 12.8, True),
]


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def probe(path: Path) -> dict:
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries',
        'format=duration:stream=codec_name,sample_rate,channels', '-of', 'json', str(path)
    ]))


def convert_images(source: Path, target: Path, folder: str) -> dict:
    files = {}
    # Prefer PNG when an installation carries both the GIF and PNG mask.
    for extension in ['.jpg', '.gif', '.png']:
        for path in sorted((source / folder).glob('*' + extension)):
            files[path.stem] = path
    result = {}
    for name in sorted(set(x.removeprefix('_') for x in files)):
        color = files.get(name)
        mask = files.get('_' + name)
        if color:
            rgba = Image.open(color).convert('RGBA')
            if mask:
                opacity = Image.open(mask).convert('L')
                assert rgba.size == opacity.size, (color, mask)
                rgba.putalpha(opacity)
        else:
            opacity = Image.open(mask).convert('L')
            rgba = Image.new('RGBA', opacity.size, (255, 255, 255, 255))
            rgba.putalpha(opacity)
        dest = target / folder / (name + '.png')
        dest.parent.mkdir(parents=True, exist_ok=True)
        rgba.save(dest, optimize=True)
        entry = {
            'url': f'assets/{folder}/{name}.png',
            'width': rgba.width, 'height': rgba.height,
            'tintable': color is None,
            'sources': [str(p.relative_to(source)) for p in [color, mask] if p],
            'sourceSha256': {str(p.relative_to(source)): digest(p) for p in [color, mask] if p},
            'sha256': digest(dest),
        }
        result[name] = entry
    return result


def parse_font(path: Path) -> dict:
    text = path.read_text(encoding='cp1252')
    definitions = {}
    for match in re.finditer(r'Define\s+(\w+)\s+(\(.*?\))\s*;', text, re.S | re.I):
        definitions[match.group(1).lower()] = ast.literal_eval(match.group(2))
    chars = definitions['charlist']
    widths = definitions['widthlist']
    rects = definitions['rectlist']
    offsets = definitions.get('offsetlist', [(0, 0)] * len(chars))
    assert len(chars) == len(widths) == len(rects) == len(offsets), path
    glyphs = {ch: {'rect': list(rect), 'advance': width, 'offset': list(offset)}
              for ch, width, rect, offset in zip(chars, widths, rects, offsets)}
    space = re.search(r"LayerSetCharWidths\s+\w+\s+\(' '\)\s+\((\d+)\)", text, re.I)
    glyphs[' '] = {'rect': [0, 0, 0, 0], 'advance': int(space[1]) if space else 8, 'offset': [0, 0]}
    ascent = re.search(r'LayerSetAscent\s+\w+\s+(\d+)', text, re.I)
    kerning_pairs = definitions.get('kerningpairs', ())
    kerning_values = definitions.get('kerningvalues', ())
    assert len(kerning_pairs) == len(kerning_values), path
    return {'image': f'assets/fonts/{path.stem}.png',
            'ascent': int(ascent[1]) if ascent else 0, 'glyphs': glyphs,
            'kerning': dict(zip(kerning_pairs, kerning_values))}


def convert_fonts(source: Path, target: Path) -> dict:
    result = {}
    for path in sorted((source / 'fonts').glob('*.txt')):
        result[path.stem] = parse_font(path)
        # Preserve exact original descriptor for tracing offsets and typography.
        shutil.copy2(path, target / 'fonts' / path.name)
    write_json(target / 'fonts' / 'metrics.json', result)
    return result


def convert_localization(source: Path, target: Path) -> dict:
    path = source / 'properties/default.xml'
    text = path.read_text(encoding='cp1252').replace('&cr;', '&#10;')
    root = ET.fromstring(text)
    result = {}
    for node in root:
        key = node.get('id')
        if not key:
            continue
        if node.tag == 'StringArray':
            result[key] = [child.text or '' for child in node]
        elif node.tag == 'Boolean':
            result[key] = node.text == 'true'
        else:
            result[key] = node.text or ''
    write_json(target / 'data' / 'strings-nl.json', result)
    return result


def convert_audio(source: Path, target: Path, skip_music: bool) -> tuple[dict, dict]:
    effects = {}
    (target / 'sounds').mkdir(parents=True, exist_ok=True)
    for path in sorted((source / 'sounds').glob('*.ogg')):
        out = target / 'sounds' / path.name
        shutil.copy2(path, out)
        info = probe(out)
        effects[path.stem] = {'url': f'assets/sounds/{path.name}',
                              'duration': float(info['format']['duration']),
                              'sha256': digest(out)}
    # The original AU is a very short silent sound used by the game.
    blank = target / 'sounds/blank.ogg'
    if not blank.exists():
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i',
                        str(source / 'sounds/blank.au'), '-c:a', 'libvorbis', '-q:a', '5', str(blank)], check=True)
    effects['blank'] = {'url': 'assets/sounds/blank.ogg',
                        'duration': float(probe(blank)['format']['duration']), 'sha256': digest(blank)}
    (target / 'music').mkdir(parents=True, exist_ok=True)
    original = source / 'music/Bookworm1.mo3'
    tracks = {}
    for name, subsong, duration, loop in MUSIC:
        out = target / 'music' / (name + '.ogg')
        if not skip_music or not out.exists():
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'libopenmpt',
                            '-subsong', str(subsong), '-i', str(original), '-t', str(duration),
                            '-c:a', 'libvorbis', '-q:a', '6', '-metadata', 'artist=Peter Hajba',
                            '-metadata', f'title=Bookworm — {name}', str(out)], check=True)
        tracks[name] = {'url': f'assets/music/{name}.ogg', 'subsong': subsong,
                        'duration': duration, 'loop': loop, 'sha256': digest(out)}
    # The menu's first order is an intro. Its documented loop starts at order 0x1C.
    out = target / 'music/menu-loop.ogg'
    if not skip_music or not out.exists():
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'libopenmpt',
                        '-subsong', '1', '-i', str(original), '-ss', '15.36', '-t', '71.7',
                        '-c:a', 'libvorbis', '-q:a', '6', '-metadata', 'artist=Peter Hajba', str(out)], check=True)
    tracks['menu']['nextTrack'] = 'menu-loop'
    tracks['menu']['loopStart'] = 15.36
    tracks['menu-loop'] = {'url': 'assets/music/menu-loop.ogg', 'subsong': 1,
                           'start': 15.36, 'duration': 71.7, 'loop': True, 'sha256': digest(out)}
    tracks['_source'] = {'path': 'music/Bookworm1.mo3', 'sha256': digest(original),
                         'artist': 'Peter Hajba', 'year': 2003}
    return effects, tracks



def add_mp3_fallbacks(target: Path, effects: dict, tracks: dict) -> None:
    """Older Safari lacks Vorbis; retain original Ogg plus an MP3 sibling."""
    def convert(job):
        folder, name, entry, quality = job
        original = target / folder / (name + '.ogg')
        output = original.with_suffix('.mp3')
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i',
                        str(original), '-c:a', 'libmp3lame', '-q:a', str(quality),
                        '-threads', '1', str(output)], check=True)
        info = probe(output)
        assert info['streams'][0]['codec_name'] == 'mp3', output
        entry['fallbackUrl'] = f'assets/{folder}/{name}.mp3'
        entry['fallbackSha256'] = digest(output)
    jobs = [('sounds', name, entry, 4) for name, entry in effects.items()]
    jobs += [('music', name, entry, 3) for name, entry in tracks.items() if not name.startswith('_')]
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(convert, jobs))


def contact_sheets(target: Path, docs: Path, images: dict) -> None:
    docs.mkdir(parents=True, exist_ok=True)
    groups = {
        'backdrops': [n for n in images if n.startswith('backdrop_')],
        'tiles-and-ui': [n for n in images if n.startswith(('tile', 'gameselect_', 'dialog', 'button_', 'bar_', 'font_tile', 'rank', 'progress'))],
        'lex-and-effects': [n for n in images if n.startswith(('lex', 'fx_', 'sparkle'))],
    }
    for group, names in groups.items():
        cell_w, cell_h, columns = (326, 280, 3) if group == 'backdrops' else (200, 165, 5)
        sheet = Image.new('RGB', (columns * cell_w, ((len(names) + columns - 1) // columns) * cell_h), '#3a3228')
        draw = ImageDraw.Draw(sheet)
        for i, name in enumerate(names):
            x, y = (i % columns) * cell_w, (i // columns) * cell_h
            entry = images[name]
            sprite = Image.open(target / 'images' / (name + '.png')).convert('RGBA')
            # Tall strips are shown at their original aspect, preserving cell layout.
            sprite.thumbnail((cell_w - 12, cell_h - 35), Image.Resampling.LANCZOS)
            sheet.paste(sprite, (x + (cell_w - sprite.width) // 2, y + 24), sprite)
            draw.text((x + 5, y + 5), name, fill='white')
            draw.text((x + 5, y + cell_h - 13), f"{entry['width']} × {entry['height']}", fill='#f0d8ad')
        sheet.save(docs / (group + '.jpg'), quality=90)


def create_icons(target: Path) -> dict:
    # Canonical icon extracted from the original executable, retained in the repo.
    # Keep every native 16/32/48px image unchanged, including its original palette.
    original = PROJECT / 'public/assets/icon-original.ico'
    data = original.read_bytes()
    reserved, kind, count = struct.unpack_from('<HHH', data)
    assert reserved == 0 and kind == 1 and count > 0, 'Invalid original icon'
    target.mkdir(parents=True, exist_ok=True)
    (target / 'icon-original.ico').write_bytes(data)
    (target / 'favicon.ico').write_bytes(data)
    with Image.open(original) as source:
        icon = source.ico.getimage((48, 48)).convert('RGBA')
    icon.save(target / 'icon-original.png', optimize=True)
    for size, filename in [(512, 'icon.png'), (256, 'icon-256.png')]:
        icon.resize((size, size), Image.Resampling.NEAREST).save(target / filename, optimize=True)

    entries = []
    for index in range(count):
        entry = data[6 + index * 16:22 + index * 16]
        length, offset = struct.unpack_from('<II', entry, 8)
        entries.append((entry[:12], data[offset:offset + length]))
    # Modern desktop packagers also need larger sizes; derive them from the B tile.
    for size in [64, 128, 256]:
        output = io.BytesIO()
        icon.resize((size, size), Image.Resampling.NEAREST).save(output, format='PNG')
        payload = output.getvalue()
        entry = struct.pack('<BBBBHHI', size % 256, size % 256, 0, 0, 1, 32, len(payload))
        entries.append((entry, payload))
    offset = 6 + len(entries) * 16
    directory, payloads = bytearray(), bytearray()
    for entry, payload in entries:
        directory.extend(entry + struct.pack('<I', offset))
        payloads.extend(payload)
        offset += len(payload)
    (target / 'icon.ico').write_bytes(struct.pack('<HHH', 0, 1, len(entries)) + directory + payloads)
    return {name: {'url': f'assets/{name}', 'sha256': digest(target / name)}
            for name in ['favicon.ico', 'icon.ico', 'icon.png', 'icon-256.png',
                         'icon-original.ico', 'icon-original.png']}


def create_ranks(target: Path, strings: dict) -> list[dict]:
    strip = Image.open(target / 'images/rankstrip.png')
    assert strip.size == (150, 4800)
    folder = target / 'ranks'
    folder.mkdir(parents=True, exist_ok=True)
    result = []
    for index in range(32):
        strip.crop((0, index * 150, 150, (index + 1) * 150)).save(folder / f'{index}.png')
        result.append({'index': index, 'name': strings['RANK_NAMES'][index], 'url': f'assets/ranks/{index}.png'})
    write_json(folder / 'manifest.json', result)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, help='Installed Bookworm Deluxe directory; required for a full import')
    parser.add_argument('--output', type=Path, default=PROJECT / 'public/assets')
    parser.add_argument('--skip-music', action='store_true', help='Reuse existing converted music')
    parser.add_argument('--icons-only', action='store_true', help='Regenerate only B-tile icons from the retained original ICO')
    args = parser.parse_args()
    target = args.output.resolve()
    if args.icons_only:
        icons = create_icons(target)
        manifest_path = target / 'manifest.json'
        if manifest_path.exists():
            manifest = json.loads(manifest_path.read_text())
            manifest.pop('sourceDirectory', None)
            manifest['icons'] = icons
            write_json(manifest_path, manifest)
        print(json.dumps({'icons': icons}))
        return
    if args.source is None:
        parser.error('--source is required unless --icons-only is used')
    source = args.source.resolve()
    if not (source / 'Bookworm.dll').is_file():
        parser.error('--source must point to the installed Bookworm Deluxe directory containing Bookworm.dll')
    target.mkdir(parents=True, exist_ok=True)
    images = convert_images(source, target, 'images')
    fonts = convert_images(source, target, 'fonts')
    metrics = convert_fonts(source, target)
    strings = convert_localization(source, target)
    ranks = create_ranks(target, strings)
    sounds, music = convert_audio(source, target, args.skip_music)
    add_mp3_fallbacks(target, sounds, music)
    manifest = {'version': 1, 'language': 'nl-NL', 'originalResolution': [640, 480],
                'images': images, 'fonts': fonts,
                'fontMetrics': 'assets/fonts/metrics.json', 'sounds': sounds, 'music': music,
                'ranks': ranks,
                'strings': 'assets/data/strings-nl.json',
                'sourceFiles': {str(p.relative_to(source)): {'bytes': p.stat().st_size, 'sha256': digest(p)}
                                for folder in ['images', 'fonts', 'sounds', 'music', 'data', 'properties']
                                for p in sorted((source / folder).glob('*')) if p.is_file() and not p.name.startswith('cached_')}}
    manifest['icons'] = create_icons(target)
    write_json(target / 'manifest.json', manifest)
    contact_sheets(target, PROJECT / 'docs/asset-previews', images)
    print(json.dumps({'images': len(images), 'fontSheets': len(fonts), 'fontMetrics': len(metrics),
                      'sounds': len(sounds), 'musicTracks': len(music) - 1, 'localizedProperties': len(strings)}))


if __name__ == '__main__':
    main()
