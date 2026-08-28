"""Debug OLE2 directory entries."""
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

print(f'File size: {len(data)}')
# Directory starts at sector 3 = offset 1536
de = bytearray(data[1536:])
print(f'Entry count in dir: {len(de) // 128}')
for i in range(min(8, len(de) // 128)):
    e = de[i*128:(i+1)*128]
    left = struct.unpack_from('<I', e, 72)[0]
    right = struct.unpack_from('<I', e, 76)[0]
    child = struct.unpack_from('<I', e, 80)[0]
    etype = e[67]
    print(f'  Entry {i}: type={etype:#x} left={left:#x} right={right:#x} child={child:#x}')
    # Decode name
    name_bytes = e[0:64]
    try:
        name = name_bytes.decode('utf-16-le').rstrip('\x00')
    except:
        name = repr(name_bytes[:20])
    print(f'    name: {name!r}')
