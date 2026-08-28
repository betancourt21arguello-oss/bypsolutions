"""Full test: build VBA project, open with olefile, list streams."""
import sys
sys.path.insert(0, '.')
from vba_builder import VBAProjectBuilder
import olefile

b = VBAProjectBuilder()
code1 = 'Attribute VB_Name = "ModGeneral"\nSub X\nEnd Sub\n'
code2 = 'Attribute VB_Name = "ThisWorkbook"\nPrivate Sub Workbook_Open()\nEnd Sub\n'
b.add_module('ModGeneral', code1, 'std')
b.add_module('ThisWorkbook', code2, 'doc')
data = b.build()

with open('_tmp/test_vba_full.bin', 'wb') as f:
    f.write(data)

print(f'Size: {len(data)}')
print(f'Magic: {data[:8].hex()}')

o = olefile.OleFileIO('_tmp/test_vba_full.bin')
streams = o.listdir()
print(f'Found {len(streams)} streams:')
for s in streams:
    print(f'  {s}')

try:
    proj = o.openstream(['PROJECT']).read()
    print(f'PROJECT: {proj[:60]}')
except Exception as e:
    print(f'PROJECT error: {e}')

try:
    vba_proj = o.openstream(['VBA', '_VBA_PROJECT']).read()
    print(f'_VBA_PROJECT: {len(vba_proj)} bytes')
except Exception as e:
    print(f'_VBA_PROJECT error: {e}')

try:
    modg = o.openstream(['VBA', 'ModGeneral']).read()
    print(f'ModGeneral stream: {len(modg)} bytes')
except Exception as e:
    print(f'ModGeneral error: {e}')

o.close()
print('OK')
