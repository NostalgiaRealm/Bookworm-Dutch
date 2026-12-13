#!/usr/bin/env python3
"""Optional independent x86 reference check; requires pefile and Unicorn2.

Run with the analysis environment's Python, for example:
    re-python tools/validation/native-board-unicorn.py

Only the selected local image is read. No game installation, native executable,
WebAssembly module or game saves are launched or changed. JSON goes to stdout.
"""
import argparse, json, struct, hashlib
from pathlib import Path
import pefile
from unicorn import Uc, UC_ARCH_X86, UC_MODE_32, UC_HOOK_CODE
from unicorn.x86_const import *

ROOT=Path(__file__).resolve().parents[2]
BINARY=ROOT/'docs/Bookworm.runtime.dll'
EXPECTED_SHA='e16a28bf0ea5543e774ed8343e1999dd2d8d0bd9a107f79ddb0de5cff7afdf27'
FREQUENCIES=[6285,2664,2314,4655,12163,1959,4214,2528,5858,2004,3696,4859,2893,6862,5764,3113,300,6845,5409,6248,3061,2471,1849,300,300,1551]
BOARD=0x600000; APP=0x601000; RNG=0x7f0000; SENTINEL=0x603000; RETURN=0x700000; SOUND=0x711000
class Probe:
 def __init__(self):
  self.uc=Uc(UC_ARCH_X86,UC_MODE_32);self.uc.mem_map(0,0x4000000)
  pe=pefile.PE(str(BINARY));self.uc.mem_write(pe.OPTIONAL_HEADER.ImageBase,pe.get_memory_mapped_image())
  self.heap=0x1000000;self.events=[];self.calls={}
  self.uc.hook_add(UC_HOOK_CODE,self.hook)
  self.put(BOARD+0x5c,APP);self.put(BOARD+0x6c,RNG);self.put(BOARD+0x400,7);self.put(BOARD+0x404,8)
  self.put(BOARD+0x19c,SENTINEL);self.put(SENTINEL,SENTINEL);self.put(SENTINEL+4,SENTINEL)
  self.put(APP,0x710000);self.put(0x710000+0x94,SOUND)
  self.put(APP+0x1288,sum(FREQUENCIES))
  for i,n in enumerate(FREQUENCIES):self.put(APP+0x128c+4*i,n)
  self.put(0x507228,-1);self.put(0x507288,0)
  self.double(BOARD+0x1a8,5.25)
  self.uc.reg_write(UC_X86_REG_FPCW,0x037f)
 def put(self,a,v):self.uc.mem_write(a,struct.pack('<I',v&0xffffffff))
 def get(self,a):return struct.unpack('<I',self.uc.mem_read(a,4))[0]
 def double(self,a,v):self.uc.mem_write(a,struct.pack('<d',v))
 def read_double(self,a):return struct.unpack('<d',self.uc.mem_read(a,8))[0]
 def ret(self,value=0,pop=0):
  sp=self.uc.reg_read(UC_X86_REG_ESP);pc=self.get(sp)
  self.uc.reg_write(UC_X86_REG_EAX,value);self.uc.reg_write(UC_X86_REG_ESP,sp+4+pop);self.uc.reg_write(UC_X86_REG_EIP,pc)
 def hook(self,uc,pc,size,user):
  if pc in [0x474560,0x4745a0,0x41d0f0,0x41d2e0,0x41d520,0x424e30,0x4428e0,SOUND]:self.calls[hex(pc)]=self.calls.get(hex(pc),0)+1
  if pc==0x4bfd25:
   size=self.get(uc.reg_read(UC_X86_REG_ESP)+4);p=self.heap;self.heap=(p+size+15)&~15;self.ret(p)
  elif pc in [0x4c0f4d,0x4c1f5d]:self.ret()
  elif pc==SOUND:
   self.events.append({'type':'sound','id':self.get(uc.reg_read(UC_X86_REG_ESP)+4)});self.ret(pop=4)
  elif pc==0x4428e0:
   sp=uc.reg_read(UC_X86_REG_ESP);self.events.append({'type':'lex','args':[self.get(sp+4),self.get(sp+8)]});self.ret(pop=8)
 def call(self,pc,this=0,args=[]):
  sp=0x3f0000;self.put(sp,RETURN)
  for i,a in enumerate(args):self.put(sp+4+i*4,a)
  self.uc.reg_write(UC_X86_REG_ESP,sp);self.uc.reg_write(UC_X86_REG_ECX,this)
  self.uc.emu_start(pc,RETURN,count=1000000)
  assert self.uc.reg_read(UC_X86_REG_EIP)==RETURN,hex(self.uc.reg_read(UC_X86_REG_EIP))
  return self.uc.reg_read(UC_X86_REG_EAX)
 def at(self,col,row):return BOARD+0x78+4*(row*7+col)
 def tiles(self):
  out=[]
  for col in range(7):
   for row in range(0 if col%2 else 1,8):
    p=self.get(self.at(col,row));out.append({'col':col,'row':row,'letter':chr(self.uc.mem_read(p+0xa4,1)[0]),'type':self.get(p+0xe8),'resistance':self.get(p+0xec),'x':self.read_double(p+8),'y':self.read_double(p+0x10)})
  return out
 def result(self):
  tiles=self.tiles();return {'letters':''.join(t['letter']for t in tiles),'rngIndex':self.get(0x5086a0),'rngSha256':hashlib.sha256(self.uc.mem_read(RNG,624*4)).hexdigest(),'previousLetterIndex':self.get(0x507228),'lastRefillLevel':self.get(0x507288),'fireBuffer':self.read_double(BOARD+0x1a8),'fireCount':self.get(BOARD+0x3a4),'tiles':tiles,'calls':self.calls.copy(),'events':self.events.copy()}

def main():
 global BINARY
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--image',type=Path,default=BINARY,help='Matching reconstructed Dutch gameplay PE image')
 args=parser.parse_args();BINARY=args.image.resolve()
 digest=hashlib.sha256(BINARY.read_bytes()).hexdigest()
 if digest!=EXPECTED_SHA:raise ValueError('Input image does not match the retained Dutch runtime SHA-256')
 import unicorn
 report={'binarySha256':digest,'emulator':'Unicorn '+unicorn.__version__,'initialInputs':{'seed':14,'previousLetterIndex':-1,'nativeLevel':0,'mode':0,'frequencyTotal':sum(FREQUENCIES)},'refillInputs':{'settleY':True,'fireNativeCoordinate':[0,3],'vacanciesNativeCoordinates':[[0,4],[1,5]],'fireBuffer':{'refill':5.25,'refill-fire':-1}},'hooks':{'0x4bfd25':'bump allocator only','0x4c0f4d':'free no-op','0x4c1f5d':'free no-op','0x711000':'fake app virtual sound endpoint ret4, events only','0x4428e0':'Lex presentation ret8, events only'},'cases':{}}
 for kind in ['initial','refill','refill-fire']:
  p=Probe();p.call(0x474560,RNG,[14]);p.call(0x41d520,BOARD)
  if kind!='initial':
   for t in p.tiles():
    address=p.get(p.at(t['col'],t['row']));p.double(address+0x10,11+57*t['row']-(28 if t['col']%2==0 else 0))
   fire=p.get(p.at(0,3));p.put(fire+0xe8,3);p.put(BOARD+0x3a4,1)
   p.put(p.at(0,4),0);p.put(p.at(1,5),0)
   if kind=='refill-fire':p.double(BOARD+0x1a8,-1)
   p.calls={};p.events=[];p.call(0x424e30,BOARD)
  report['cases'][kind]=p.result()
 print(json.dumps(report,indent=2))

if __name__=='__main__':main()
