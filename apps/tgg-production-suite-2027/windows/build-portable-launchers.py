#!/usr/bin/env python3
"""Build a small Windows x64 PE launcher using free GNU binutils, with no SDK download.
The launcher opens a local TGG HTML application in Edge app mode, falling back to
the default browser. The desktop WebView2 host in Program.cs is a separate build."""
from pathlib import Path
import struct, subprocess, tempfile, sys
ROOT=Path(__file__).resolve().parent.parent
out=Path(sys.argv[1] if len(sys.argv)>1 else ROOT/'artifacts'/'portable-windows');out.mkdir(parents=True,exist_ok=True)
def round_up(n,a):return (n+a-1)//a*a
def p16(v):return struct.pack('<H',v)
def p32(v):return struct.pack('<I',v)
def p64(v):return struct.pack('<Q',v)
def wide(s):return '.short '+','.join(str(n) for n in struct.unpack('<'+'H'*(len((s+'\0').encode('utf-16-le'))//2),(s+'\0').encode('utf-16-le')))
def build(mode,asset,title):
    src=r'''
.intel_syntax noprefix
.section .text
.global entry
entry:
 sub rsp, 0x58
 xor ecx, ecx
 lea rdx, [rip+pathbuf]
 mov r8d, 32750
 call qword ptr [rip+iat_filename]
 test eax,eax
 jz failure
 cmp eax,32749
 jae failure
 lea rdi,[rip+pathbuf]
 mov ecx,eax
 lea rdi,[rdi+rcx*2]
findslash:
 cmp rdi,0
 je failure
 lea rax,[rip+pathbuf]
 cmp rdi,rax
 jbe failure
 sub rdi,2
 cmp word ptr [rdi],92
 jne findslash
 add rdi,2
 lea rsi,[rip+assetname]
copyasset:
 lodsw
 stosw
 test ax,ax
 jnz copyasset
 lea rcx,[rip+pathbuf]
 call qword ptr [rip+iat_attr]
 cmp eax,-1
 je failure
 # Build --app="file:///C:/..."; escape special URI characters by falling back to default browser.
 lea rdi,[rip+parambuf]
 lea rsi,[rip+edgeprefix]
copyprefix:
 lodsw
 test ax,ax
 jz copypathbegin
 stosw
 jmp copyprefix
copypathbegin:
 lea rsi,[rip+pathbuf]
copypath:
 lodsw
 test ax,ax
 jz appendquote
 cmp ax,35
 je fallback
 cmp ax,37
 je fallback
 cmp ax,63
 je fallback
 cmp ax,92
 jne storechar
 mov ax,47
storechar:
 stosw
 jmp copypath
appendquote:
 mov ax,34
 stosw
 xor eax,eax
 stosw
 xor ecx,ecx
 lea rdx,[rip+openword]
 lea r8,[rip+edgename]
 lea r9,[rip+parambuf]
 mov qword ptr [rsp+0x20],0
 mov qword ptr [rsp+0x28],1
 call qword ptr [rip+iat_shell]
 cmp rax,32
 ja success
fallback:
 xor ecx,ecx
 lea rdx,[rip+openword]
 lea r8,[rip+pathbuf]
 xor r9d,r9d
 mov qword ptr [rsp+0x20],0
 mov qword ptr [rsp+0x28],1
 call qword ptr [rip+iat_shell]
 cmp rax,32
 ja success
failure:
 xor ecx,ecx
 lea rdx,[rip+errtext]
 lea r8,[rip+apptitle]
 mov r9d,0x10
 call qword ptr [rip+iat_msg]
 mov ecx,1
 call qword ptr [rip+iat_exit]
success:
 xor ecx,ecx
 call qword ptr [rip+iat_exit]
 int3
code_end:
.org 0x1000
impdesc:
.long int_k-entry+0x1000,0,0,kernelname-entry+0x1000,iat_k-entry+0x1000
.long int_s-entry+0x1000,0,0,shellname-entry+0x1000,iat_s-entry+0x1000
.long int_u-entry+0x1000,0,0,username-entry+0x1000,iat_u-entry+0x1000
.zero 20
impdesc_end:
.p2align 3
int_k: .quad hint_filename-entry+0x1000,hint_attr-entry+0x1000,hint_exit-entry+0x1000,0
int_s: .quad hint_shell-entry+0x1000,0
int_u: .quad hint_msg-entry+0x1000,0
iat_k:
iat_filename: .quad hint_filename-entry+0x1000
iat_attr: .quad hint_attr-entry+0x1000
iat_exit: .quad hint_exit-entry+0x1000
.quad 0
iat_s:
iat_shell: .quad hint_shell-entry+0x1000
.quad 0
iat_u:
iat_msg: .quad hint_msg-entry+0x1000
.quad 0
iat_end:
.p2align 1
hint_filename: .short 0; .asciz "GetModuleFileNameW"
.p2align 1
hint_attr: .short 0; .asciz "GetFileAttributesW"
.p2align 1
hint_exit: .short 0; .asciz "ExitProcess"
.p2align 1
hint_shell: .short 0; .asciz "ShellExecuteW"
.p2align 1
hint_msg: .short 0; .asciz "MessageBoxW"
kernelname: .asciz "KERNEL32.dll"
shellname: .asciz "SHELL32.dll"
username: .asciz "USER32.dll"
.p2align 1
'''
    for name,value in [('openword','open'),('edgename','msedge.exe'),('edgeprefix','--app="file:///'),('assetname','assets\\'+asset),('apptitle',title),('errtext','Could not open TGG. Keep the assets folder next to this launcher and make sure a modern browser is installed.')]:
        src+=f'{name}: {wide(value)}\n'
    src+='''
idata_end:
.org 0x2000
pathbuf: .space 65536
parambuf: .space 65664
bss_end:
'''
    with tempfile.TemporaryDirectory() as d:
        d=Path(d);(d/'launch.s').write_text(src)
        subprocess.run(['as','--64','-o',str(d/'launch.o'),str(d/'launch.s')],check=True)
        reloc=subprocess.check_output(['objdump','-r',str(d/'launch.o')],text=True)
        if 'R_X86_64' in reloc:raise RuntimeError('Unresolved relative relocation')
        subprocess.run(['objcopy','-O','binary','-j','.text',str(d/'launch.o'),str(d/'launch.bin')],check=True)
        raw=(d/'launch.bin').read_bytes()
        labels={}
        for line in subprocess.check_output(['nm','-n',str(d/'launch.o')],text=True).splitlines():
            a,t,n=line.split();labels[n]=int(a,16)
    fa=0x200;sa=0x1000;header=0x200
    ct=raw[:labels['code_end']];iv=raw[0x1000:labels['idata_end']];bss=labels['bss_end']-0x2000
    cr=round_up(len(ct),fa);ir=round_up(len(iv),fa);image=round_up(0x3000+bss,sa)
    # Construct a standard PE32+ image with x64 entry point, import directory, and non-executable writable data.
    dos=bytearray(0x80);dos[:2]=b'MZ';struct.pack_into('<I',dos,0x3c,0x80)
    coff=struct.pack('<HHIIIHH',0x8664,3,0,0,0,0xf0,0x0023)
    opt=bytearray(0xf0)
    struct.pack_into('<HBBIIIIIQIIHHHHHHIIIIHHQQQQII',opt,0,0x20b,14,0,cr,ir,bss,0x1000,0x1000,0x140000000,sa,fa,6,0,0,0,6,0,0,image,header,0,2,0x0100,0x100000,0x4000,0x100000,0x4000,0,16)
    struct.pack_into('<II',opt,112+1*8,0x1000+labels['impdesc'],labels['impdesc_end']-labels['impdesc'])
    struct.pack_into('<II',opt,112+12*8,0x1000+labels['iat_k'],labels['iat_end']-labels['iat_k'])
    def sec(name,vs,va,rs,rp,flags):return struct.pack('<8sIIIIIIHHI',name.encode().ljust(8,b'\0'),vs,va,rs,rp,0,0,0,0,flags)
    sections=sec('.text',len(ct),0x1000,cr,header,0x60000020)+sec('.idata',len(iv),0x2000,ir,header+cr,0xc0000040)+sec('.bss',bss,0x3000,0,0,0xc0000080)
    blob=bytes(dos)+b'PE\0\0'+coff+bytes(opt)+sections
    assert len(blob)<=header
    blob=blob.ljust(header,b'\0')+ct.ljust(cr,b'\0')+iv.ljust(ir,b'\0')
    exe=out/(mode+'.exe');exe.write_bytes(blob)
    dump=subprocess.check_output(['objdump','-p',str(exe)],text=True)
    for symbol in ['GetModuleFileNameW','GetFileAttributesW','ShellExecuteW','MessageBoxW','ExitProcess']:
        assert symbol in dump,symbol
    print(exe.name,len(blob),'bytes; PE32+ imports verified')
build('TGG-Sound-Studio-2027','index.html','TGG Sound Studio')
build('TGG-CCTV-2027','cctv.html','TGG CCTV')
build('TGG-Piano-2027','piano.html','TGG Piano')
build('TGG-FX-Lab-2027','fx.html','TGG FX Lab')
(out/'assets').mkdir(exist_ok=True)
for name in ['index.html','cctv.html','piano.html','fx.html']:(out/'assets'/name).write_bytes((ROOT/name).read_bytes())
