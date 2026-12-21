#!/usr/bin/env python3
"""Compare every shipped ZIP/tar member with the corresponding staged runtime."""
import hashlib
import json
from pathlib import Path
import plistlib
import stat
import tarfile
import zipfile

from macos_signatures import verify_signatures

if not __debug__:
    raise SystemExit('Verification requires Python assertions')
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'release'
PKG = json.loads((ROOT / 'package.json').read_text())
PREFIX = f"Bookworm-Dutch-{PKG['version']}-"


def digest(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        h.update(chunk)
    return h.digest()


def files(directory, prefix=''):
    return {prefix + f.relative_to(directory).as_posix(): f for f in directory.rglob('*')
            if f.is_symlink() or f.is_file()}


def check_bytes(actual, original):
    with actual, original.open('rb') as source:
        assert digest(actual) == digest(source), original


def check_zip(filename, expected):
    links = 0
    with zipfile.ZipFile(OUT / filename) as archive:
        seen = set()
        for item in archive.infolist():
            if item.is_dir():
                continue
            assert item.filename not in seen, item.filename
            seen.add(item.filename)
            path = expected[item.filename]
            mode = item.external_attr >> 16
            assert stat.S_ISLNK(mode) == path.is_symlink(), item.filename
            if path.is_symlink():
                links += 1
                assert archive.read(item).decode() == str(path.readlink()), path
                assert path.resolve(strict=True).is_relative_to(OUT), path
            else:
                check_bytes(archive.open(item), path)  # ZipExtFile also verifies CRC at end of stream
                if filename.startswith(PREFIX + 'mac-'):
                    assert (mode & 0o111) == (path.stat().st_mode & 0o111), item.filename
        assert seen == set(expected), set(expected) ^ seen
    return {'files': len(seen), 'links': links, 'crc': True}


def check_tar(filename):
    expected = files(OUT / 'linux-unpacked', PREFIX + 'linux-x64/')
    seen = set()
    with tarfile.open(OUT / filename, 'r|gz') as archive:
        for item in archive:
            if item.isdir():
                continue
            assert item.isfile() and item.name not in seen, item.name
            seen.add(item.name)
            check_bytes(archive.extractfile(item), expected[item.name])
            if item.name.endswith('/bookworm-dutch'):
                assert item.mode & 0o111
    assert seen == set(expected), set(expected) ^ seen
    return {'files': len(seen), 'executable': True}


def check_mac(filename, folder, cpu):
    bundle = OUT / folder / (PKG['productName'] + '.app')
    info = plistlib.loads((bundle / 'Contents/Info.plist').read_bytes())
    assert info['CFBundleIdentifier'] == PKG['build']['appId']
    assert info['CFBundleShortVersionString'] == PKG['version']
    assert (bundle / 'Contents/Resources' / info['CFBundleIconFile']).is_file()
    assert (bundle / 'Contents/MacOS' / info['CFBundleExecutable']).stat().st_mode & 0o111
    seal = plistlib.loads((bundle / 'Contents/_CodeSignature/CodeResources').read_bytes())
    assert 'hash2' in seal['files2']['Resources/app.asar']
    result = check_zip(filename, files(bundle, bundle.name + '/'))
    assert result['links'] > 0
    signed = verify_signatures(bundle)
    executables = signed.pop('binaries')
    for exe in executables:
        assert cpu in {a['cpuType'] for a in exe['architectures']}, exe['path']
    result.update(machOFiles=len(executables), signatureChecks=signed)
    return result


def main():
    report = {}
    web = files(ROOT / 'dist')
    classic = files(ROOT / 'dist-classic', 'classic/')
    assert 'index.html' in web and 'classic/index.html' in classic
    assert not set(web).intersection(classic)
    report[PREFIX + 'web.zip'] = check_zip(PREFIX + 'web.zip', web | classic)
    report[PREFIX + 'win-x64.zip'] = check_zip(PREFIX + 'win-x64.zip', files(OUT / 'win-unpacked'))
    report[PREFIX + 'linux-x64.tar.gz'] = check_tar(PREFIX + 'linux-x64.tar.gz')
    for arch, folder, cpu in [('x64', 'mac', 0x01000007), ('arm64', 'mac-arm64', 0x0100000c)]:
        filename = PREFIX + f'mac-{arch}.zip'
        report[filename] = check_mac(filename, folder, cpu)
    print(json.dumps(report))


if __name__ == '__main__':
    main()
