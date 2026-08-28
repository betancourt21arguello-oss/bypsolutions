#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Constructor de vbaProject.bin para inyectar en .xlsm.
Usa OLE2Writer para generar el contenedor OLE y datos binarios de módulos VBA.
"""
import os, sys, re, struct, hashlib
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from ole2_writer import OLE2Writer

# ─── DATOS FIJOS DE PLANTILLA ──────────────────────────────────────────────

VBA_PROJECT_DATA = bytes.fromhex(
    "cc618500000100ff0908000009040000e404010000000000000000000100040002001c012a005c0047007b0030"
    "0030003000320030003400450046002d0030003000300030002d0030003000300030002d004300300030003000"
    "2d003000300030003000300030003000300030003000340036007d00230034002e00300023003900230043003a"
    "005c00500072006f006700720061006d002000460069006c00650073005c0043006f006d006d006f006e002000"
    "460069006c00650073005c004d006900630072006f0073006f006600740020005300680061007200650064005c"
    "005600420041005c0056004200410036005c0056004200450036002e0044004c004c0023005600690073007500"
    "61006c00200042006100730069006300200046006f00720020004100700070006c00690063006100740069006f"
    "006e0073000000000000000000000000001a012a005c0047007b00300030003000320030003800310033002d00"
    "30003000300030002d0030003000300030002d0043003000300030002d00300030003000300030003000300030"
    "0030003000340036007d00230034002e00300023003900230043003a005c00500072006f006700720061006d00"
    "2000460069006c00650073005c0043006f006d006d006f006e002000460069006c00650073005c004d00690063"
    "0072006f0073006f006600740020005300680061007200650064005c005600420041005c005600420041003600"
    "5c0056004200450036002e0044004c004c002300560069007300750061006c002000420061007300690063002000"
    "46006f00720020004100700070006c00690063006100740069006f006e007300000000000000000000000000"
)

SRP_STREAMS = {
    0: bytes.fromhex(
        "0201000019000c004300b9001000c3000f0004000000402000001000c0000000000000000000000000000000"
        "0000000004000000400400000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000"
    ),
    1: bytes.fromhex(
        "0000000003000000202000020000000000000000000000000000000000000000000000000000000000000000"
        "00000000000000000000000000000000000000000000000000000000000000000000000000"
    ),
    2: bytes.fromhex(
        "1600000034120000010000000000000040509202000017010011070000a4f3a9015c01000060000000010000"
        "0004000000000000000000000000000000000026034000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "00000000000000000000000000000000000000000000000000"
    ),
    3: bytes.fromhex(
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000"
        "0000000000000000000000000000000000000000000000"
    ),
}

def build_module_header(code_text, doc=False):
    """Cabecera binaria para un módulo VBA."""
    perf_size = 0x01f0 if doc else 0x04f0
    sig = b'\x01\x16\x01\x00'
    pdata = struct.pack('<HHI', 0xF004, 0x0000, 0x000000C4)
    cache = b'\x00' * perf_size
    return sig + pdata + cache

def build_code_body(code_text):
    """Código VBA en formato de stream de módulo."""
    lines = code_text.split('\n')
    body = b''
    for line in lines:
        cleaned = line.rstrip('\r')
        if not cleaned.strip():
            continue
        body += b'\x01'
        body += cleaned.encode('cp1252', errors='replace')
        body += b'\x00\x00'
    return body

def make_guid():
    import uuid
    return str(uuid.uuid4()).upper()

class VBAProjectBuilder:
    def __init__(self):
        self.modules = []

    def add_module(self, name, code_text, module_type='std'):
        self.modules.append((name, module_type, code_text))

    def build(self):
        writer = OLE2Writer()
        writer.add_stream(['PROJECT'], self._build_project())
        writer.add_stream(['PROJECTwm'], self._build_projectwm())
        writer.add_stream(['VBA', '_VBA_PROJECT'], VBA_PROJECT_DATA)
        for i, data in sorted(SRP_STREAMS.items()):
            writer.add_stream(['VBA', f'__SRP_{i}'], data)
        writer.add_stream(['VBA', 'dir'], self._build_dir())
        for name, mtype, code in self.modules:
            writer.add_stream(['VBA', name], build_module_stream(name, code, mtype == 'doc'))
        return writer.build()

    def _build_project(self):
        lines = [f'ID="{make_guid()}"']
        lines.append('Document=ThisWorkbook/&H00000000')
        for name, mtype, code in self.modules:
            if mtype == 'doc' and name != 'ThisWorkbook':
                lines.append(f'Document={name}/&H00000000')
        for name, mtype, code in self.modules:
            if mtype == 'std':
                lines.append(f'Module={name}')
        lines.extend([
            'Name="VBAProject"', 'HelpContextID="0"',
            'VersionCompatible32="393222000"',
            'CMG="DBD966ECE4F0E4F0E4F0E4F0"',
            'DPB="5557E86E18E919E919E9"',
            'GC="CFCD72F09610111111111EE"',
            '', '[Host Extender Info]',
            '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000',
            '', '[Workspace]', 'ThisWorkbook=0, 0, 0, 0, C',
        ])
        for name, mtype, code in self.modules:
            if mtype == 'doc':
                lines.append(f'{name}=0, 0, 0, 0, C')
            else:
                lines.append(f'{name}=110, 145, 994, 721, ')
        return ('\r\n'.join(lines) + '\r\n').encode('ascii', errors='replace')

    def _build_projectwm(self):
        data = bytearray()
        for name, mtype, code in self.modules:
            data.extend(name.encode('utf-16-le'))
            data.extend(b'\x00\x00')
        data.extend(b'\x00\x00')
        return bytes(data)

    def _build_dir(self):
        std_modules = [n for n, t, c in self.modules if t == 'std']
        doc_modules = [n for n, t, c in self.modules if t == 'doc']
        all_names = doc_modules + [n for n in std_modules if n not in doc_modules]
        buf = bytearray()
        buf.extend(self._make_projectinformation())
        buf.extend(self._make_references())
        buf.extend(struct.pack('<HH', 0x2F, 2))
        buf.extend(struct.pack('<H', len(all_names) + 1))
        buf.extend(self._make_module_record('ThisWorkbook', True))
        for name in std_modules:
            buf.extend(self._make_module_record(name, False))
        for name in doc_modules:
            if name != 'ThisWorkbook':
                buf.extend(self._make_module_record(name, True))
        buf.extend(struct.pack('<HH', 0x3C, 0))
        for name in all_names:
            buf.extend((name + '\0').encode('ascii'))
        pad = (-len(buf)) % 4
        if pad: buf.extend(b'\x00' * pad)
        return bytes(buf)

    def _make_projectinformation(self):
        buf = bytearray()
        buf.extend(struct.pack('<HH', 0x0001, 0))
        buf.extend(struct.pack('<HH', 1252, 0x0409))
        buf.extend(b'VBAProject\x00')
        buf.extend(b'\x00\x00\x00' + b'\x00' * 10)
        pi_size = len(buf) - 4
        buf[2:4] = struct.pack('<H', pi_size)
        return bytes(buf)

    def _make_references(self):
        return bytes.fromhex(
            "0f00a80254002d00000000400000000000000000000000000000000000000000000000000000000000000000"
            "002e00000052656769737472795c5374616e6461726420444c732c000000457863656c2e4558450000000000"
            "00000000000000001000c002001600d00054002d000000004000000000000000000000000000000000000000"
            "00000000000000000000000000005e00000052656769737472795c5374616e6461726420444c720000005374"
            "646f6c65320000000000000000000000000016000e02001200e2005a002d0000000040000000000000000000"
            "00000000000000000000000000000000000000000000006400000052656769737472795c5374616e64617264"
            "20444c536e0000004f66666963652e4558450000000000000000000000010000b002001600c602001a00aa00"
            "5a002d00000000400000000000000000000000000000000000000000000000000000000000000000005c0000"
            "0052656769737472795c5374616e6461726420444c76000000564245324e000000322e444c4c000000000000"
            "0000000000020000b002"
        )

    def _make_module_record(self, name, is_doc):
        buf = bytearray()
        buf.extend(struct.pack('<HH', 0x31, 0))
        buf.extend(struct.pack('<H', 0x33 if is_doc else 0x32))
        n1 = (name + '\0').encode('ascii')
        buf.extend(struct.pack('<HH', 0x34, len(n1)))
        buf.extend(n1)
        n1u = (name + '\0').encode('utf-16-le')
        buf.extend(struct.pack('<HH', 0x47, len(n1u)))
        buf.extend(n1u)
        sn1 = (name + '\0').encode('ascii')
        buf.extend(struct.pack('<HH', 0x31, len(sn1)))
        buf.extend(sn1)
        buf.extend(struct.pack('<HH', 0x3C, 0))
        return bytes(buf)
def build_module_stream(name, code_text, doc=False):
    """Stream binario completo para un módulo VBA."""
    header = build_module_header(code_text, doc)
    body = build_code_body(code_text)
    return header + body