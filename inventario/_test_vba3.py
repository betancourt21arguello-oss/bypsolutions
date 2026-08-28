"""Test para validar vbaProject.bin generado."""
import sys, olefile
sys.path.insert(0, '.')
from vba_builder import VBAProjectBuilder
b = VBAProjectBuilder()
code1 = 'Attribute VB_Name = "ModG"\nSub X\nEnd Sub\n'
code2 = 'Attribute VB_Name = "ThisWorkbook"\nPrivate Sub Workbook_Open()\nEnd Sub\n'
b.add_module('ModGeneral', code1, 'std')
b.add_module('ThisWorkbook', code2, 'doc')
data = b.build()
print('Size:', len(data))
with open('_tmp/test_vba.bin', 'wb') as f:
    f.write(data)
o = olefile.OleFileIO('_tmp/test_vba.bin')
for p in o.listdir():
    print(' ', p)
o.close()
print('OK')