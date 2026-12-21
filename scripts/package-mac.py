#!/usr/bin/env python3
"""Make ad-hoc signed Electron ZIPs, preserving macOS framework symlinks.

Uses the same pinned apple-codesign tool as Bear's Imagine That! on Linux.
On macOS this uses the system codesign tool. Neither path uses signing secrets.
"""
import hashlib
import json
from pathlib import Path
import platform
import subprocess
import tarfile
import tempfile
import urllib.request

PROJECT = Path(__file__).resolve().parents[1]
OUT = PROJECT / 'release'
PKG = json.loads((PROJECT / 'package.json').read_text())
ENTITLEMENTS = PROJECT / 'scripts/entitlements.mac.plist'
TOOL = 'apple-codesign-0.29.0-x86_64-unknown-linux-musl'
URL = f'https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign/0.29.0/{TOOL}.tar.gz'
ARCHIVE_HASH = 'dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002'
TOOL_HASH = 'dab9a7465f96aba3c81e793775510f745b91a46b6418e89f7317b5d8fc7bcea2'


def checked(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Expected SHA-256 {expected} for the apple-codesign tool')
    return data


def cross_signer():
    if platform.system() != 'Linux' or platform.machine() != 'x86_64':
        raise SystemExit('Build macOS packages on macOS or Linux x86-64.')
    cache = OUT / '.tools'
    cache.mkdir(exist_ok=True)
    archive = cache / f'{TOOL}.tar.gz'
    if not archive.exists():
        with urllib.request.urlopen(URL, timeout=90) as response:
            archive.write_bytes(checked(response.read(), ARCHIVE_HASH))
    checked(archive.read_bytes(), ARCHIVE_HASH)
    with tarfile.open(archive, 'r:gz') as tar:
        for name in ('rcodesign', 'COPYING'):
            member = tar.getmember(f'{TOOL}/{name}')
            if not member.isfile():
                raise ValueError(f'Unexpected file type for {name}')
            data = tar.extractfile(member).read()
            if name == 'rcodesign':
                checked(data, TOOL_HASH)
            (cache / name).write_bytes(data)
    executable = cache / 'rcodesign'
    executable.chmod(0o755)
    return executable


def sign(app, tool):
    helpers = sorted(p for p in app.rglob('*.app') if not p.is_symlink())
    if not helpers:
        raise ValueError(f'Missing helper applications in {app}')
    if tool:
        command = [tool, '--config-file', '/dev/null', 'sign', '--timestamp-url', 'none',
                   '--code-signature-flags', 'runtime', '--entitlements-xml-file', ENTITLEMENTS]
        for helper in helpers:
            # Nested Electron helpers do not inherit the top-level flags.
            name = helper.relative_to(app)
            command += ['--code-signature-flags', f'{name}:runtime',
                        '--entitlements-xml-file', f'{name}:{ENTITLEMENTS}']
        subprocess.run([*command, app], check=True)
    else:
        # Keep Electron's upstream framework signatures. Only the renamed
        # helper and main application bundles were changed by the packager.
        for bundle in [*helpers, app]:
            subprocess.run(['codesign', '--force', '--sign', '-', '--timestamp=none',
                            '--options', 'runtime', '--entitlements', ENTITLEMENTS, bundle], check=True)
        subprocess.run(['codesign', '--verify', '--deep', '--strict', app], check=True)


def main():
    tool = None if platform.system() == 'Darwin' else cross_signer()
    for folder, arch in [('mac', 'x64'), ('mac-arm64', 'arm64')]:
        app = OUT / folder / (PKG['productName'] + '.app')
        sign(app, tool)
        name = f"Bookworm-Dutch-{PKG['version']}-mac-{arch}.zip"
        with tempfile.TemporaryDirectory(dir=OUT) as work:
            temporary = Path(work) / name
            # The default cross-platform archive command can duplicate a
            # framework three times by following its internal links.
            subprocess.run(['zip', '-qry', temporary, app.name], cwd=app.parent, check=True)
            temporary.replace(OUT / name)
        print(f'{name} ({(OUT / name).stat().st_size} bytes, ad-hoc signed)')


if __name__ == '__main__':
    main()
