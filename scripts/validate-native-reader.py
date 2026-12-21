"""Read-only Dutch save compatibility check. No installation or player directory is accessed."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys
from tempfile import TemporaryDirectory
import subprocess

from capstone import Cs, CS_ARCH_X86, CS_MODE_32
import pefile
from unicorn import (Uc, UcError, UC_ARCH_X86, UC_MODE_32, UC_HOOK_CODE,
                     UC_PROT_EXEC, UC_PROT_READ, UC_PROT_WRITE)
from unicorn.x86_const import (UC_X86_REG_EAX, UC_X86_REG_EBP, UC_X86_REG_EBX,
                              UC_X86_REG_EDI, UC_X86_REG_EIP, UC_X86_REG_ESI,
                              UC_X86_REG_ESP)

ROOT = Path(__file__).resolve().parents[1]
IMAGE = ROOT / 'original-game-decompiled/inputs/Bookworm.runtime.dll'
FIXTURE = ROOT / 'tests/fixtures/native-classic-v3.dat'
IMAGE_HASH = 'e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27'
FIXTURE_HASH = '710e9055dc0f237b24d4aa992b603122a030011ec526794ea25c3f85b1c20ef0'
START = 0x422453  # Successful fopen branch, just before first fread.
END = 0x422EB7    # About to call fclose, before UI restoration.
FILE = 0x69210000

# This is the port's actual exporter. Its output goes directly to the emulated
# input stream. Nothing writes to a save directory or replaces the fixture.
EDIT = """
import {readFileSync} from 'node:fs';
import {importNativeSave,exportNativeSave} from './src/native-save.js';
const {state:s}=importNativeSave(readFileSync('tests/fixtures/native-classic-v3.dat'));
s.mode=process.argv[1];
s.selected=[0,1,2];
for (const [i,letter] of [...'HET'].entries())
  Object.assign(s.board[i],{letter,type:['normal','green','gold'][i]});
Object.assign(s,{
  score:4210,level:2,bonusWord:'BOEK',elapsedMs:125000,levelElapsedMs:55000,
  bestWord:{word:'WOORD',score:720},longestWord:{word:'BOEKWORM',score:500},
  actionClock:s.mode==='action'?1720:0,fireBuffer:3.75
});
Object.assign(s.stats,{score:4210,words:9,tiles:38,letters:38,shuffles:1});
Object.assign(s.levelStats,{score:1210,words:3,tiles:13,letters:13});
process.stdout.write(exportNativeSave(s,{dictionary:['HET']}));
"""


def require(ok, message):
    if not ok:
        raise ValueError(message)


def checked(path, expected):
    data = path.read_bytes()
    require(sha256(data).hexdigest() == expected, f'Unexpected input hash for {path.name}')
    return data


def run(image, payload, mode, played=None):
    cpu = Uc(UC_ARCH_X86, UC_MODE_32)
    rw = UC_PROT_READ | UC_PROT_WRITE
    cpu.mem_map(0, 0x1000, rw)  # MSVC exception-list head at fs:[0].
    cpu.mem_map(0x400000, 0x157000, rw)
    cpu.mem_write(0x400000, image)
    cpu.mem_protect(0x401000, 0xdf000, UC_PROT_READ | UC_PROT_EXEC)
    cpu.mem_map(0x1000000, 0x100000, rw)
    cpu.mem_map(0x2000000, 0x100000, rw)

    def put(address, value):
        cpu.mem_write(address, struct.pack('<I', value))

    def get(address):
        return struct.unpack('<I', cpu.mem_read(address, 4))[0]

    def word(address):
        size = get(address + 0x14)
        require(size <= 104, 'Unexpected word length')
        data = address + 4 if get(address + 0x18) < 16 else get(address + 4)
        return cpu.mem_read(data, size).decode('ascii')

    heap = 0x1000000

    def allocate(size):
        nonlocal heap
        result = heap
        heap += (max(size, 1) + 15) & ~15
        require(heap <= 0x1100000, 'Save reader exceeded fixture heap')
        return result

    def child(parent, offset, size):
        obj = allocate(size)
        put(parent + offset, obj)
        return obj

    def sentinel(parent, offset):
        head = child(parent, offset, 12)
        put(head, head)
        put(head + 4, head)
        return head

    # Objects normally created before opening a file. No board, word, timer,
    # score or other expected result is populated here.
    board = allocate(0x500)
    app = child(board, 0x5c, 0x1300)
    rng = child(board, 0x6c, 2496)
    bar = child(board, 0x158, 0x100)
    for parent, offset in [(board, 0x70), (bar, 0x5c)]:
        particles = child(parent, offset, 0x80)
        child(particles, 8, 2496)
        sentinel(particles, 0x14)
    effects = child(board, 0x74, 0x80)
    child(effects, 8, 2496)
    selection = sentinel(board, 0x19c)
    total = child(board, 0x318, 0x80)
    level = child(board, 0x31c, 0x80)
    for address in [board + 0x218, board + 0x298, board + 0x2fc, board + 0x320,
                    board + 0x340, total + 0x38, total + 0x58, level + 0x38, level + 0x58]:
        put(address + 0x18, 15)  # Empty small-string capacity.
    for register, value in [(UC_X86_REG_ESI, board), (UC_X86_REG_EDI, FILE),
                            (UC_X86_REG_EBP, 15), (UC_X86_REG_EBX, 0),
                            (UC_X86_REG_ESP, 0x20f0000)]:
        cpu.reg_write(register, value)

    offset = 0
    reads = Counter()
    seen = Counter()

    def intercept(machine, pc, _size, _context):
        nonlocal offset
        sp = machine.reg_read(UC_X86_REG_ESP)
        seen[pc] += 1
        if pc == 0x422bb8:
            # Construct the outer widget without any window system. Resume at
            # the real virtual load dispatch, with the original vtable.
            lex = child(board, 0x3c0, 0xd0)
            put(lex, 0x4e6470)
            machine.reg_write(UC_X86_REG_EIP, 0x422c2f)
        elif pc == 0x422c3e:
            # Visibility callback after the widget load.
            machine.reg_write(UC_X86_REG_EIP, 0x422c4f)
        elif pc in (0x4c17dc, 0x4bfd25, 0x4c0f4d):
            # CRT fread, operator new and operator delete. No host files.
            caller = get(sp)
            if pc == 0x4c17dc:
                dst, size, count, stream = struct.unpack('<4I', machine.mem_read(sp + 4, 16))
                length = size * count
                require(stream == FILE and size == 1, 'Unexpected native stream arguments')
                require(offset + length <= len(payload), 'Native read past end')
                if length:
                    machine.mem_write(dst, payload[offset:offset+length])
                reads[caller] += 1
                offset += length
                machine.reg_write(UC_X86_REG_EAX, count)
            elif pc == 0x4bfd25:
                machine.reg_write(UC_X86_REG_EAX, allocate(get(sp + 4)))
            machine.reg_write(UC_X86_REG_ESP, sp + 4)
            machine.reg_write(UC_X86_REG_EIP, caller)

    readers = (0x41c7e0, 0x474d70, 0x445910, 0x43c8d0, 0x43cbe0, 0x41f740,
               0x41f520, 0x442780, 0x47d430)
    for pc in (0x4c17dc, 0x4bfd25, 0x4c0f4d, 0x422bb8, 0x422c3e, *readers):
        cpu.hook_add(UC_HOOK_CODE, intercept, begin=pc, end=pc)
    try:
        cpu.emu_start(START, END, count=200000)
    except UcError as error:
        pc = cpu.reg_read(UC_X86_REG_EIP)
        ins = next(Cs(CS_ARCH_X86, CS_MODE_32).disasm(cpu.mem_read(pc, 15), pc))
        raise RuntimeError(f'{offset} bytes read before {pc:#x} {ins.mnemonic} {ins.op_str}') from error
    require(cpu.reg_read(UC_X86_REG_EIP) == END and get(cpu.reg_read(UC_X86_REG_ESP)) == FILE,
            'Native reader did not reach fclose')
    require(offset == len(payload) and reads[0x422ea7] == 1, 'Footer did not end at EOF')
    require([seen[pc] for pc in readers] == [52, 4, 1, 2, 1, 2, 2, 1, 1], 'Native reader counts differ')
    require(cpu.mem_read(rng, 2496) == payload[13:2509], 'Board RNG mismatch')
    tiles = {}
    for y in range(8):
        for x in range(7):
            tile = get(board + 0x78 + 4 * (7 * y + x))
            require(bool(tile) == bool(y or x % 2), 'Unexpected tile presence')
            if tile:
                require((get(tile + 0x30), get(tile + 0x34)) == (x, y), 'Tile coordinates differ')
                tiles[x, y] = tile
    path = []
    node = get(selection)
    for _ in range(get(board + 0x1a0)):
        path.append(get(node + 8))
        node = get(node)
    require(node == selection, 'Incomplete native selection list')
    got = dict(mode=get(app + 0x11c4), score=get(total + 8), level=get(board + 0x434) + 1,
               elapsed=get(board + 0x188) + get(board + 0x18c), levelTime=get(board + 0x18c),
               selected=word(board + 0x218), bonus=word(board + 0x2fc),
               best=word(total + 0x38), longest=word(total + 0x58),
               actionTicks=get(board + 0x3a8))
    if played is not None:
        # Compare actual x86 objects with the browser's saved state, independently
        # of the port's .dat importer. The native format stores whole seconds.
        require(played['mode'] == mode, 'Saved mode mismatch')
        require(cpu.mem_read(rng, 2496) == struct.pack('<624I', *played['randomState']['words']),
                'RNG words differ from browser save')
        level_seconds = int(played['levelElapsedMs'] // 1000)
        expected = dict(mode=int(mode == 'action'), score=played['score'], level=played['level'],
                        elapsed=int((played['elapsedMs'] - played['levelElapsedMs']) // 1000) + level_seconds,
                        levelTime=level_seconds, selected='', bonus=played['bonusWord'],
                        best=played['bestWord']['word'], longest=played['longestWord']['word'],
                        actionTicks=1000 - int(played['actionClock'] // 10))
        require(got == expected, f'Played state mismatch {got} vs {expected}')
        require(not path and not played['selected'] and played['score'] > 4210, 'Word not submitted')
        require(get(total + 0xc) == played['stats']['words'] == 10, 'Word counter mismatch')
        types = ['normal', 'green', 'gold', 'fire', 'sapphire', 'diamond']
        require(len(played['board']) == len(tiles) == 52, 'Unexpected board length')
        for (x, y), address in tiles.items():
            pos = (0, 7, 15, 22, 30, 37, 45)[x] + y - (1 if x % 2 == 0 else 0)
            tile = played['board'][pos]
            require(get(address + 0xe8) == types.index(tile['type']), f'Type differs at {pos}')
            require(cpu.mem_read(address + 0xa4, 1)[0] == ord(tile['letter']), f'Letter differs at {pos}')
    elif mode == 'fixture':
        reference = dict(mode=0, score=0, level=1, elapsed=6, levelTime=6, selected='KEDE',
                         bonus='', best='', longest='', actionTicks=1000)
        require(got == reference and len(path) == 4, f'Fixture mismatch {got}')
    else:
        expected = dict(mode=int(mode == 'action'), score=4210, level=2, elapsed=125, levelTime=55,
                        selected='HET', bonus='BOEK', best='WOORD', longest='BOEKWORM',
                        actionTicks=828 if mode == 'action' else 1000)
        require(got == expected, f'Edited field mismatch {got}')
        require(path == [tiles[0, y] for y in (1, 2, 3)], 'Wrong selected tile pointers')
        for i, tile in enumerate(path):
            require(get(tile + 0xe8) == i and cpu.mem_read(tile + 0xa4, 1)[0] == b'HET'[i],
                    'Wrong edited tile')
        require((get(total + 0xc), get(total + 0x54), get(total + 0x74)) == (9, 720, 500),
                'Total statistics differ')
        require((get(level + 8), get(level + 0xc)) == (1210, 3), 'Level statistics differ')
        require(struct.unpack('<d', cpu.mem_read(board + 0x1a8, 8))[0] == 3.75, 'Fire buffer differs')
    return dict(case=mode, bytes=offset, fread=sum(reads.values()), sha256=sha256(payload).hexdigest(),
                tiles=len(tiles), **got)


if __name__ == '__main__':
    pe = pefile.PE(data=checked(IMAGE, IMAGE_HASH), fast_load=True)
    image = pe.get_memory_mapped_image()
    print(json.dumps(run(image, checked(FIXTURE, FIXTURE_HASH), 'fixture')))
    with TemporaryDirectory(prefix='bookworm-native-') as name:
        work = Path(name)
        for mode in ('classic', 'action'):
            edited = subprocess.check_output(['node', '--input-type=module', '-e', EDIT, mode], cwd=ROOT)
            print(json.dumps(run(image, edited, mode)), flush=True)
            (work / f'{mode}.dat').write_bytes(edited)
        if len(sys.argv) > 1:
            if len(sys.argv) != 2:
                raise SystemExit('Pass an extracted website directory or --live')
            site = '--live' if sys.argv[1] == '--live' else str(Path(sys.argv[1]).resolve(strict=True))
            subprocess.run(['node', 'scripts/check-native-download.mjs', name, site], cwd=ROOT, check=True)
            for edition in ('recomp', 'classic'):
                for mode in ('classic', 'action'):
                    key = f'{edition}-{mode}'
                    played = json.loads((work / f'{key}.json').read_text())
                    payload = (work / f'played-{key}.dat').read_bytes()
                    print(json.dumps(dict(edition=edition, **run(image, payload, mode, played))))
