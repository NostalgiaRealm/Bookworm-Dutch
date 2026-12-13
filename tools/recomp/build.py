"""Translate the Dutch Bookworm gameplay routines from x86 into WebAssembly."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import struct

from recompile import Recompiler, CODE_MAP, MAP_LO, MEM_PAGES, LOCALS_DECL
from recompile import G_ST0, L_EAX, L_EDX, L_IA
from runtime import ModuleContext, build_runtime_helpers, MATH_IMPORTS
from lift import FnLifter
from wasmgen import *

ROOT = Path(__file__).resolve().parents[2]
SHA = 'e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27'
# Exit PCs immediately before display/audio or other unneeded pieces of Board::Update.
FRAGMENTS = {0x4258cd: (0x42590a,0x42598c), 0x425956: (0x42595e,0x42598c),
             0x425b26: (0x425c4b,), 0x425f12: (0x425f5c,0x4261c3)}
ROOTS = set(FRAGMENTS) | {
    0x423520, 0x423750, 0x429970, 0x41d2d0, 0x44cba0,  # input
    0x41fcd0, 0x41fdb0, 0x41e400, 0x41cca0, 0x421870,  # words
    0x41d520, 0x474560, 0x4745a0, 0x41d0f0,  # dealing and random numbers
    0x425480, 0x424e30, 0x421df0, 0x429120, 0x428730, 0x41fbb0, 0x4284c0,  # board
}
HOOKS = {
    0x3f0130: 4,
    0x438b70: 8, 0x442e80: 20, 0x47c6d0: 8, 0x47c7d0: 4,
    0x43c670: 8, 0x445830: 4, 0x423090: 12, 0x43cb90: 56,
    0x485380: 8, 0x47a3c0: 0, 0x4232c0: 8, 0x424490: 8,
    0x4428e0: 8, 0x3f0100: 0, 0x3f0110: 4, 0x3f0120: 8, 0x429120: 8,
    0x4bfd25: 0, 0x4c0f4d: 0, 0x4c1f5d: 0,
    0x4bfd49: 0, 0x4bfd89: 0, 0x4c141e: 0, 0x401667: 8, 0x4c0c10: 0,
}


def _ftol_inline(lift, i, block, index):
    # __ftol: truncates ST(0) to edx:eax, pops it, restores the control word.
    # The argument was moved to G_ST0 by the x87 call convention.
    c = lift.c
    rt = lift.ctx.rt
    c.gget(G_ST0)
    c.call(rt['ftol'])
    c.set(L_IA)
    c.get(L_IA)
    c.op(I32_WRAP_I64)
    c.set(L_EAX)
    if lift.edx_live(block, index + 1):
        c.get(L_IA)
        c.i64(32)
        c.op(I64_SHR_U, I32_WRAP_I64)
        c.set(L_EDX)


class Image:
    base = 0x400000
    entry = 0x423520
    iat = {}

    def u32(self, addr):
        return struct.unpack_from('<I', self.mem, addr-self.base)[0]

    def same_text(self, addr, other):
        return all(0x401000 <= a < 0x4df390 for a in (addr, other))


def discover(img, starts):
    rec = Recompiler(img, {}, {0x4c141e}, [], {a: {'pop': p} for a,p in HOOKS.items()}, fpu_pc=53)
    rec.replacements[0x4c1828] = {'inline': _ftol_inline, 'fpu': (1, 0)}
    rec.replacements[0x429120]["keep_body"] = True
    # Make the original branch destination observable to the host. The
    # replacement epilogues are decoded in memory only, outside each fragment.
    from recompile import Insn
    for exits in FRAGMENTS.values():
        for end in exits:
            for i in rec.md.disasm(struct.pack('<BIB', 0xb8,end,0xc3), end):
                rec.decoded[i.address] = Insn(i)
    rec.force_uses = set(FRAGMENTS)
    rec.address_taken = ROOTS
    rec.real_entries = starts | ROOTS
    rec.discover()
    if rec.problems:
        raise ValueError(rec.problems)
    return rec


def source():
    img = Image()
    img.mem = (ROOT / 'docs/Bookworm.runtime.dll').read_bytes()
    if hashlib.sha256(img.mem).hexdigest() != SHA:
        raise ValueError('Wrong Bookworm runtime image')
    corpus = ROOT / 'original-game-decompiled'
    catalog = corpus / json.loads((corpus/'latest.json').read_text())['export'] / 'functions.tsv'
    with catalog.open() as f:
        starts = {int(row['address'], 16) for row in csv.DictReader(f, delimiter='\t')}
    return img, starts


# Native constants read directly by translated code. Mutable game variables
# (e.g. the RNG index) are initialized by the host for each player.
DATA = [(0x42d9a0,0x42da70), (0x4e0be0,0x4e0c58), (0x4e1df8,0x4e1e04), (0x4e06b8,0x4e08f0), (0x4e0bc8,0x4e0bd0), (0x4f9e20,0x4f9e28),
        (0x5071f8,0x507228), (0x509a38,0x509a40)]


def compile_module(rec):
    rec.analyse_fpu()
    rec.analyse_inputs()
    for f in rec.funcs.values():
        rec.analyse_flags(f)
    ctx = ModuleContext(rec)
    mod = ctx.mod
    host = mod.add_import('env', 'host', [I32]*5, [I32])
    ctx.trace_imp = mod.add_import('env', 'trace', [I32]*5, [])
    rec.trace_set = ROOTS
    for name,p,r in MATH_IMPORTS:
        ctx.rt[name] = mod.add_import('env', name, p, r)
    for n in range(12):
        mod.add_global(F64 if n in (1,2) else I32, 0x27f if n == 3 else 0)
    for name,t,loc,c in build_runtime_helpers(ctx, len(mod.imports)):
        mod.add_func(t, loc, c.b, 'rt_'+name)
    table = [mod.add_func(ctx.type0, [], bytes([UNREACHABLE]), 'invalid_pointer')]
    for addr,pop in sorted(HOOKS.items()):
        c = Code()
        c.get(0)
        c.i32(4+pop)
        c.op(I32_ADD)
        c.i32(addr)
        for arg in range(4):
            c.get(arg)
        c.call(host)
        ctx.func_idx[addr] = mod.add_func(ctx.type0, [], c.b, 'host_%x'%addr)
    first = len(mod.imports) + len(mod.funcs)
    order = sorted(rec.funcs)
    for n,addr in enumerate(order):
        if addr not in HOOKS:
            ctx.func_idx[addr] = first+n
    for addr in order:
        fn = rec.funcs[addr]
        if not fn.fpu_ok:
            raise ValueError((fn.name, fn.notes))
        body = FnLifter(ctx, fn).run()
        idx = mod.add_func(ctx.type0, LOCALS_DECL, body, fn.name)
        if addr in ROOTS:
            mod.exports.append(('f%x'%addr, 0, idx))
    for addr,idx in sorted(ctx.func_idx.items()):
        mod.data.append((CODE_MAP+2*(addr-MAP_LO),struct.pack('<H',len(table))))
        table.append(idx)
    mod.table_size = len(table)
    mod.elems.append((0, table))
    mod.mem_pages = MEM_PAGES
    mod.exports.append(('memory',2,0))
    for n,name in enumerate(('ebx','ebp','esi','edi'),8):
        mod.exports.append((name,3,n))
    for lo,hi in DATA:
        mod.data.append((lo,bytes(rec.img.mem[lo-Image.base:hi-Image.base])))
    return bytes(mod.encode())


INPUT = Path(__file__).with_name('bookworm-x86.json')
OUTPUT = ROOT/'src/generated/bookworm.wasm'


def capture(img, starts):
    """Retain the reachable instruction spans and constants, never a PE file."""
    rec = discover(img, starts)
    regions = []
    epilogues = {pc for exits in FRAGMENTS.values() for end in exits for pc in (end, end+5)}
    ranges = [(i.addr, i.next) for i in rec.decoded.values() if i.addr not in epilogues]
    for lo,hi in sorted(ranges+DATA):
        if regions and regions[-1][1] >= lo:
            regions[-1][1] = max(regions[-1][1],hi)
        else:
            regions.append([lo,hi])
    data = {
        'image_sha256': SHA,
        'functions': ['%08x'%a for a in sorted(rec.funcs)],
        'regions': {'%08x'%lo:img.mem[lo-img.base:hi-img.base].hex() for lo,hi in regions}
    }
    return (json.dumps(data,indent=2)+'\n').encode()


def from_snapshot(raw):
    data = json.loads(raw)
    if data['image_sha256'] != SHA:
        raise ValueError('Snapshot does not target the expected Dutch runtime')
    img = Image()
    # INT3, not zero padding, for any unexpected excursion from the recorded code.
    img.mem = bytearray(b'\xcc')*0x110000
    for start,hex_bytes in data['regions'].items():
        offset = int(start,16)-img.base
        region = bytes.fromhex(hex_bytes)
        img.mem[offset:offset+len(region)] = region
    starts = {int(address,16) for address in data['functions']}
    rec = discover(img, starts)
    if set(rec.funcs) != starts or any(b.kind == 'trap' for f in rec.funcs.values() for b in f.blocks.values()):
        raise ValueError('Incomplete native inputs. Recapture from the verified image.')
    return rec


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', action='store_true', help='refresh x86 slices from the local Ghidra export and image')
    parser.add_argument('--check', action='store_true', help='verify byte-for-byte reproducibility without writing')
    args = parser.parse_args()
    if args.capture:
        img,starts = source()
        raw = capture(img,starts)
        if args.check and raw.decode() != INPUT.read_text(encoding='utf-8'):
            raise SystemExit('Native inputs differ from the verified DLL')
    else:
        raw = INPUT.read_bytes()
    rec = from_snapshot(raw)
    wasm = compile_module(rec)
    if args.capture and wasm != compile_module(discover(img,starts)):
        raise ValueError('Snapshot and full-image recompilation differ')
    if args.check:
        if OUTPUT.read_bytes() != wasm:
            raise SystemExit('Stale Wasm. Run npm run recompile.')
    else:
        if args.capture:
            INPUT.write_bytes(raw)
        OUTPUT.parent.mkdir(exist_ok=True)
        OUTPUT.write_bytes(wasm)
    count=sum(f.insn_count for f in rec.funcs.values())-sum(2*len(exits) for exits in FRAGMENTS.values())
    print(f'{len(rec.funcs)-len(FRAGMENTS)} functions + {len(FRAGMENTS)} Update fragments, {count} x86 instructions')
    print(f'{len(wasm)} bytes  {hashlib.sha256(wasm).hexdigest()}  {OUTPUT.name}')


if __name__ == '__main__':
    main()
