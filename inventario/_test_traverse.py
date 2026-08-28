"""Test olefile traversal."""
import sys
sys.path.insert(0, '.')
from vba_builder import VBAProjectBuilder
import olefile

b = VBAProjectBuilder()
b.add_module('ModGeneral', 'Attribute VB_Name = "ModGeneral"\nSub X\nEnd Sub\n', 'std')
b.add_module('ThisWorkbook', 'Attribute VB_Name = "ThisWorkbook"\nPrivate Sub Workbook_Open()\nEnd Sub\n', 'doc')
data = b.build()
with open('_tmp/test_vba_traverse.bin', 'wb') as f:
    f.write(data)

print(f'Size: {len(data)}')

o = olefile.OleFileIO('_tmp/test_vba_traverse.bin')
print(f'Root entry: {o.root.name!r}')
print(f'Root storage type: {o.root.stor}')
print(f'Root child: {o.root.child}')

# Try to list root's children
try:
    children = o.listdir()
    print(f'listdir(): {children}')
except Exception as e:
    print(f'listdir error: {e}')

# Check if we can find any file
try:
    print('Exists PROJECT:', o.exists('PROJECT'))
except Exception as e:
    print(f'exists error: {e}')

try:
    print('Exists VBA:', o.exists('VBA'))
except Exception as e:
    print(f'exists VBA error: {e}')

try:
    print('Exists Root Entry:', o.exists('Root Entry'))
except Exception as e:
    print(f'exists Root Entry error: {e}')

o.close()
