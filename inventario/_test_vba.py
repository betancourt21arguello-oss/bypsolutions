import sys
sys.path.insert(0, 'd:/crm byp solutions/inventario')
from vba_builder import VBAProjectBuilder, build_code_body, build_module_stream

code1 = '''Attribute VB_Name = "ModGeneral"
Sub Test()
    MsgBox "Hello"
End Sub
'''

# Test build_code_body
body = build_code_body(code1)
print('Body len:', len(body))
print('Contains Test:', b'Test' in body)
print('Body[:40]:', body[:40].hex())

# Test full builder
builder = VBAProjectBuilder()
builder.add_module('ModGeneral', code1, 'std')
code2 = '''Attribute VB_Name = "ThisWorkbook"
Private Sub Workbook_Open()
    MsgBox "open"
End Sub
'''
builder.add_module('ThisWorkbook', code2, 'doc')

result = builder.build()
print('VBA Project size:', len(result))
print('Magic:', result[:8].hex())
print('Contains ModGeneral:', b'ModGeneral' in result)
print('Contains ThisWorkbook:', b'ThisWorkbook' in result)
print('OK')
