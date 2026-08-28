"""Debug full VBA project OLE2."""
import sys, struct
sys.path.insert(0, '.')
from vba_builder import VBAProjectBuilder

b = VBAProjectBuilder()
b.add_module('ModGeneral', 'Attribute VB_Name = "ModGeneral"\nSub X\nEnd Sub\n', 'std')
b.add_module('ThisWorkbook', 'Attribute VB_Name = "ThisWorkbook"\nPrivate Sub Workbook_Open()\nEnd Sub\n', 'doc')
data = b.build()

print(f'File size: {len(data)} sectors: {len(data)//512}')

# Read header fields
print(f'Header magic: {data[:8].hex()}')
print(f'Num dir sectors (offset 40): {struct.unpack_from("<I", data, 40)[0]}')
print(f'Num FAT sectors (offset 44): {struct.unpack_from("<I", data, 44)[0]}')
print(f'First dir sector (offset 48): {struct.unpack_from("<I", data, 48)[0]}')

dstart = struct.unpack_from('<I', data, 48)[0]
doff = dstart * 512

print(f'\nFAT entries (sector 1):')
fat_start = 512
for s in range(min(20, len(data)//512)):
    e = struct.unpack_from('<I', data, fat_start + s*4)[0]
    if e != 0xFFFFFFFF:
        print(f'  Sector {s}: {e:#010x}')

print(f'\nDirectory at offset {doff}:')
for i in range(min(20, (len(data)-doff)//128)):
    e = data[doff + i*128 : doff + (i+1)*128]
    etype = e[66]
    left = struct.unpack_from('<I', e, 68)[0]
    right = struct.unpack_from('<I', e, 72)[0]
    child = struct.unpack_from('<I', e, 76)[0]
    name = e[0:64].decode('utf-16-le', errors='replace').rstrip('\x00')[:30]
    print(f'  [{i}] type={etype} name={name!r} left={left:#x} right={right:#x} child={child:#x}')
