#!/usr/bin/env python3
"""Check a shipped desktop archive via an isolated X server and real input.

No injected game state, debug switches or browser automation. Runs one fresh
profile and one restart per invocation. Evidence goes in release/validation-*.
"""
import argparse
import array
from datetime import datetime, timezone
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess as sp
import sys
import tempfile
import time
import zipfile

from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
TARGETS = {'wine': 'win-x64.zip', 'tar': 'linux-x64.tar.gz', 'appimage': 'linux-x86_64.AppImage'}
LAYOUT = (1100, 850)
ASSETS = ROOT / 'public/assets/images'


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def screenshot(output):
    sp.run(['import', '-window', 'root', '-depth', '8', output], timeout=5, check=True)
    with Image.open(output) as image:
        if image.size != LAYOUT:
            raise RuntimeError(f'Unexpected display {image.size}')
        return image.convert('RGB').crop((0, 12, 1100, 837)).resize((640, 480))


def difference(a, b, region):
    delta = ImageChops.difference(a.crop(region), b.crop(region))
    return round(sum(ImageStat.Stat(delta).mean) / 3, 3)


def art(name):
    with Image.open(ASSETS / (name + '.png')) as image:
        return image.convert('RGBA')


def instruction(*steps, wait=0.45):
    sp.run(['xte', *steps], timeout=4, check=True)
    time.sleep(wait)


def click(x, y, wait=0.45):
    instruction(f'mousemove {round(x * 1100 / 640)} {round(y * 1100 / 640 + 12.5)}',
                'usleep 55000', 'mouseclick 1', wait=wait)


def interact(folder, returning, reference):
    click(315, 400, 0.9)
    screenshot(folder / '01-player.png')
    if not returning:
        instruction('str boektest', 'usleep 100000', 'key Return', wait=0.65)
    menu = screenshot(folder / '02-menu.png')
    click(460, 82, 0.65)
    prompt = screenshot(folder / '03-prompt.png')
    if not returning:
        error = difference(prompt, art('backdrop_help').convert('RGB'), (12, 12, 625, 197))
        if error > 16:
            raise RuntimeError(f'Expected the tutorial, artwork delta {error}')
        click(326, 448)
    instruction('key Return', wait=2.1)  # acknowledge the hint or confirm resume
    board = screenshot(folder / '04-board.png')
    board_error = difference(board, art('backdrop_board').convert('RGB'), (9, 87, 206, 210))
    if board_error > 25:
        raise RuntimeError(f'Expected the board, artwork delta {board_error}')
    if returning:
        menu_error = difference(menu, reference[0], (44, 156, 244, 182))
        tiles_error = difference(board, reference[1], (239, 42, 614, 421))
        if menu_error > 1 or tiles_error > 1:
            raise RuntimeError(f'Restored player/board differ ({menu_error}, {tiles_error})')
    click(260, 68)
    selected = screenshot(folder / '05-selection.png')
    changed = difference(board, selected, (240, 46, 282, 89))
    if changed < 3:
        raise RuntimeError('Click did not select the first tile')
    click(260, 68)
    click(102, 462)
    instruction('key Return', wait=0.65)
    screenshot(folder / '06-saved-menu.png')
    click(441, 401)
    instruction('key Return')
    return (menu, board), {'boardDelta': board_error, 'selectionDelta': changed,
                           **({'savedMenuDelta': menu_error, 'savedBoardDelta': tiles_error} if returning else {})}


def launch(command, env, folder, report, reference):
    folder.mkdir()
    title = art('backdrop_title')
    title.alpha_composite(art('logo_title'), (26, 8))
    title = title.convert('RGB')
    screenshot(folder / 'before-launch.png')
    report.update(startedUtc=datetime.now(timezone.utc).isoformat(), captures=[], firstTitleSeconds=None)
    log = folder / 'launch.log'
    audio = folder / 'audio.raw'
    with log.open('wb') as stderr, audio.open('wb') as samples:
        recorder = sp.Popen(['parec', '-d', env['PULSE_SINK'] + '.monitor', '--raw', '--rate=16000',
                             '--channels=1', '--format=s16le'], stdout=samples, stderr=stderr)
        start = time.monotonic()
        player = sp.Popen(command, env=env, cwd=env['HOME'], stdout=stderr, stderr=stderr, start_new_session=True)
        try:
            for delay in (.2, .5, 1, 1.5, 2, 3, 4, 6, 8, 11, 14, 17, 20, 25, 30):
                time.sleep(max(0, delay - (time.monotonic() - start)))
                elapsed = round(time.monotonic() - start, 3)
                frame = screenshot(folder / f'passive-{elapsed:06.3f}.png')
                error = difference(frame, title, (7, 7, 632, 249))
                report['captures'].append({'seconds': elapsed, 'titleDelta': error})
                if error < 14:
                    if report['firstTitleSeconds'] is None:
                        report['firstTitleSeconds'] = elapsed
                    elif elapsed >= report['firstTitleSeconds'] + 0.45:
                        break
                if player.poll() is not None:
                    raise RuntimeError(f'Exited before title, code {player.returncode}')
            else:
                raise RuntimeError('No stable title screen before first input')
            result, checks = interact(folder, reference is not None, reference)
            report.update(checks)
            report['exitCode'] = player.wait(timeout=12)
            if report['exitCode'] != 0:
                raise RuntimeError(f"Bad exit {report['exitCode']}")
        finally:
            if player.poll() is None:
                os.killpg(player.pid, signal.SIGTERM)
                player.wait(timeout=10)
            recorder.terminate()
            recorder.wait(timeout=5)
            report['gpuErrors'] = [s for s in log.read_text(errors='replace').splitlines()
                                   if re.search(r'gpu process|gpu_process_host|DXVK.*err', s, re.I)][:10]
    pcm = array.array('h', audio.read_bytes())
    report['audioRms'] = round(math.sqrt(sum(x * x for x in pcm) / max(1, len(pcm))), 1)
    if report['audioRms'] < 4:
        raise RuntimeError('Silent output on the private audio monitor')
    report['status'] = 'passed'
    return result


def verify(target):
    archive = ROOT / 'release' / f'Bookworm-Dutch-{VERSION}-{TARGETS[target]}'
    prefix = ROOT / 'release' / f'validation-{VERSION}'
    prefix.mkdir(exist_ok=True)
    evidence = Path(tempfile.mkdtemp(prefix=target + '-', dir=prefix))
    print(evidence, flush=True)
    report = {'version': VERSION, 'archive': archive.name, 'sha256': digest(archive),
              'display': os.environ['DISPLAY'], 'size': LAYOUT, 'startedUtc': datetime.now(timezone.utc).isoformat(),
              'interfaces': Path('/proc/net/dev').read_text().splitlines()[2:], 'fresh': {}, 'restart': {}}
    if any(line.split(':')[0].strip() != 'lo' for line in report['interfaces']):
        raise RuntimeError('External network interfaces present')
    sink = 'bookworm' + str(os.getpid())
    module = sp.check_output(['pactl', 'load-module', 'module-null-sink', f'sink_name={sink}'], text=True).strip()
    try:
        with tempfile.TemporaryDirectory(prefix='bookworm-launch-') as tmp:
            directory = Path(tmp)
            env = dict(os.environ, HOME=tmp, XDG_CONFIG_HOME=tmp + '/config', XDG_CACHE_HOME=tmp + '/cache',
                       XDG_DATA_HOME=tmp + '/data', PULSE_SINK=sink, XDG_SESSION_TYPE='x11')
            env.pop('WAYLAND_DISPLAY', None)
            if target == 'wine':
                with zipfile.ZipFile(archive) as source:
                    source.extractall(directory)
                env.update(WINEPREFIX=tmp + '/prefix', WINEARCH='win64',
                           WINEDLLOVERRIDES='mscoree,mshtml=', WINEDEBUG='-all,err+all')
                report['wine'] = sp.check_output(['wine', '--version'], env=env, text=True).strip()
                with (evidence / 'wineboot.log').open('wb') as log:
                    sp.run(['wineboot', '--init'], env=env, stdout=log, stderr=log, check=True, timeout=60)
                command = ['wine', directory / 'Bookworm Dutch.exe']
            elif target == 'tar':
                sp.run(['tar', 'xzf', archive, '--strip-components=1', '-C', directory], check=True)
                command = [directory / 'bookworm-dutch']
            else:
                executable = directory / archive.name
                shutil.copy2(archive, executable)
                command = [executable, '--appimage-extract-and-run']
            report['command'] = [str(x).replace(tmp, '<temporary>') for x in command]
            try:
                fresh = launch(command, env, evidence / 'fresh', report['fresh'], None)
                launch(command, env, evidence / 'restart', report['restart'], fresh)
            finally:
                if target == 'wine':
                    sp.run(['wineserver', '-k'], env=env, timeout=10)
                    sp.run(['wineserver', '-w'], env=env, timeout=20)
        report['result'] = 'passed'
    except Exception as error:
        report.update(result='failed', error=str(error))
        raise
    finally:
        sp.run(['pactl', 'unload-module', module], timeout=8)
        (evidence / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        print(json.dumps(report, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', choices=TARGETS)
    parser.add_argument('--version', default=VERSION, help='Archive version to exercise')
    args = parser.parse_args()
    if not re.fullmatch(r'\d+\.\d+\.\d+', args.version):
        parser.error('Invalid release number')
    VERSION = args.version
    if 'BOOKWORM_TEST_DISPLAY' not in os.environ:
        os.execvpe('unshare', ['unshare', '--map-current-user', '--net', 'xvfb-run', '-a', '-s',
                   '-screen 0 1100x850x24', sys.executable, __file__, *sys.argv[1:]],
                   {**os.environ, 'BOOKWORM_TEST_DISPLAY': 'private'})
    verify(args.target)
