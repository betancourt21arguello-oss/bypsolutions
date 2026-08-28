"""Debug OLE2 sector layout."""
import sys, struct
sys.path.insert(0, '.')
import importlib
import ole2_writer as m
importlib.reload(m)

w = m.OLE2Writer()
w.add_stream(['PROJECT'], b'123')
w.add_stream(['VBA', 'Module1'], b'456' * 10)
w.add_stream(['VBA', 'dir'], b'\x00' * 200)
data = w.build()

print(f'File size: {len(data)} sectors: {len(data)//512}')
print()

# Read header
fds = struct.unpack_from('<I', data, 44)[0]
print(f'Num dir sectors: {fds}')
dstart = struct.unpack_from('<I', data, 48)[0]
print(f'First dir sector: {dstart}')
doff = dstart * 512
print(f'Dir starts at offset: {doff}')

# Read FAT (sector 1)
fat_off = 1 * 512
print(f'\nFAT at offset {fat_off}:')
for s in range(min(15, len(data)//512)):
    e = struct.unpack_from('<I', data, fat_off + s*4)[0]
    if e != 0xFFFFFFFF:
        print(f'  Sector {s}: {e:#010x}')

# Read directory entries
print(f'\nDirectory entries at offset {doff}:')
for i in range(min(15, (len(data)-doff)//128)):
    e = data[doff + i*128 : doff + (i+1)*128]
    left = struct.unpack_from('<I', e, 68)[0]
    right = struct.unpack_from('<I', e, 72)[0]
    child = struct.unpack_from('<I', e, 76)[0]
    etype = e[66]
    name = e[0:64].decode('utf-16-le', errors='replace').rstrip('\x00')[:20]
    print(f'  [{i}] type={etype} name={name!r} left={left:#x} right={right:#x} child={child:#x}')
