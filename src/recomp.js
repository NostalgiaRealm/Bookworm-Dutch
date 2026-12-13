// The same module runs in Electron, browsers (including a subdirectory) and Node tests.
const source = new URL('./generated/bookworm.wasm', import.meta.url);
async function readModule(url) {
  if (typeof window === 'undefined' && url.protocol === 'file:') {
    const fs = 'node:fs/promises';
    return (await import(/* @vite-ignore */ fs)).readFile(url);
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Bookworm WebAssembly: HTTP ${response.status}`);
  return response.arrayBuffer();
}

const hooks = new Map(), calls = new Map();
const env = {
  host(address, sp, eax, ecx, edx) {
    const hook = hooks.get(address);
    if (!hook) throw new Error(`Unbound Bookworm import 0x${address.toString(16)}`);
    return hook(ecx, native.i32.subarray((sp >>> 2)+1, (sp >>> 2)+33), eax, edx) ?? eax;
  },
  trace(address) { calls.set(address, (calls.get(address) ?? 0)+1); },
  pow2: x => 2**x, pow2m1: x => 2**x-1, fmod: (x,y) => x%y,
  frem: (x,y) => x-Math.round(x/y)*y, rdtsc: () => BigInt(Math.floor(performance.now()*1e6)),
};
Object.setPrototypeOf(env, Math);
const {instance} = await WebAssembly.instantiate(await readModule(source), {env});
const {buffer} = instance.exports.memory;
const RANDOM = 0x7f0000, CURSOR = 0x5086a0 >>> 2, SCRATCH = 0x800000;
const mt = new Uint32Array(buffer, RANDOM, 624);
let next = SCRATCH, depth = 0, peak = 0;

export const native = {
  u8: new Uint8Array(buffer), i32: new Int32Array(buffer), view: new DataView(buffer),
  calls,
  on(address, fn) { hooks.set(address, fn); },
  fragment(address, registers) {
    for (const r of ['ebx','ebp','esi','edi']) instance.exports[r].value = registers[r] ?? 0;
    const sp = 0x3df000-depth*0x4000;
    this.u8.fill(0, sp, sp+0x100);
    const exit = this.call(address,registers.ecx,[],registers.eax,registers.edx);
    return {sp,exit};
  },
  call(address, ecx=0, args=[], eax=0, edx=0) {
    const fn = instance.exports['f'+address.toString(16)];
    if (!fn) throw new Error(`Missing translated routine 0x${address.toString(16)}`);
    if (depth >= 8 || args.length > 32) throw new RangeError('Native stack exhausted');
    const sp = 0x3df000 - depth*0x4000;
    this.i32[sp>>>2] = 0;
    this.i32.set(args, (sp>>>2)+1);
    depth++;
    try {
      const [end, value] = fn(sp, eax, ecx, edx);
      if (end !== sp+4 && end !== sp+4+args.length*4)
        throw new Error(`Bad stack return at 0x${address.toString(16)} (${end-sp})`);
      return value;
    } finally { depth--; }
  },
  // Every host operation materializes fresh objects. No temporary native pointer
  // is kept by a profile or persisted in a save.
  reset() {
    if (depth) throw new Error('Cannot reset inside native code');
    next = SCRATCH;
  },
  alloc(size) {
    if (!Number.isInteger(size) || size < 0 || Math.max(1,size) > 0xa00000-next)
      throw new RangeError('Native scratch memory exhausted');
    const ptr = next;
    next = (ptr+Math.max(size,1)+15)&~15;
    peak = Math.max(peak, next-SCRATCH);
    this.u8.fill(0, ptr, next);
    return ptr;
  },
  get peakBytes() { return peak; },
  loadRandom(state) {
    if (state.words?.length !== 624 || !Number.isInteger(state.index) || state.index < 0 || state.index > 624)
      throw new RangeError('Invalid MT19937 state');
    mt.set(state.words);
    this.i32[CURSOR] = state.index;
    return RANDOM;
  },
  saveRandom(state) {
    state.index = this.i32[CURSOR];
    for (let i=0; i<624; i++) state.words[i] = mt[i];
  },
  seed(seed) {
    this.call(0x474560, RANDOM, [seed]);
    return {words: Array.from(mt), index: this.i32[CURSOR]};
  },
};

native.on(0x4bfd25, (_,args) => native.alloc(args[0]));
for (const addr of [0x4c0f4d,0x4c1f5d]) native.on(addr, () => 0); // arena release at reset
native.on(0x4c0c10, (_, [dst,src,size]) => {
  native.u8.copyWithin(dst,src,src+size);
  return dst;
});
// MSVC 7.1 basic_string buffer growth, replacing the Windows exception allocator.
native.on(0x401667, (str, [requested, length]) => {
  const capacity = requested|15, data = native.alloc(capacity+1);
  const old = native.i32[(str+24)>>2] < 16 ? str+4 : native.i32[(str+4)>>2];
  native.u8.copyWithin(data,old,old+length);
  native.i32[(str+4)>>2] = data;
  native.i32[(str+20)>>2] = length;
  native.i32[(str+24)>>2] = capacity;
  return str;
});
for (const addr of [0x4bfd49,0x4bfd89,0x4c141e]) native.on(addr, () => {
  throw new RangeError(`MSVC container error 0x${addr.toString(16)}`);
});
