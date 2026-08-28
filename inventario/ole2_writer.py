import struct

SECTOR_SIZE = 512
MINI_SECTOR_SIZE = 64
MINI_CUTOFF = 4096

class OLE2Writer:
    def __init__(self):
        self.streams = {}
        self.storages = set()
        self.mini_offsets = {}

    def add_stream(self, path_parts, data):
        self.streams[tuple(path_parts)] = data
        for i in range(1, len(path_parts)):
            self.storages.add(tuple(path_parts[:i]))

    def build(self):
        ssize = SECTOR_SIZE
        msize = MINI_SECTOR_SIZE
        mini_data = {}
        large_data = {}
        for path, d in self.streams.items():
            if len(d) < MINI_CUTOFF:
                mini_data[path] = d
            else:
                large_data[path] = d
        
        mini_order = sorted(mini_data.keys())
        mini_stream = b''
        for p in mini_order:
            self.mini_offsets[p] = len(mini_stream)
            mini_stream += mini_data[p]
        if mini_stream:
            pad = (-len(mini_stream)) % msize
            mini_stream += b'\x00' * pad
        num_mini = len(mini_stream) // msize if mini_stream else 0

        large_order = sorted(large_data.keys())
        large_content = b''
        for p in large_order:
            self.large_offsets[p] = len(large_content)
            large_content += large_data[p]
        pad = (-len(large_content)) % ssize
        if pad: large_content += b'\x00' * pad
        num_large = len(large_content) // ssize

        ms_pad = mini_stream
        pms = (-len(ms_pad)) % ssize
        if pms and pms != ssize: ms_pad += b'\x00' * pms
        num_ms_sectors = len(ms_pad) // ssize if ms_pad else 0

        dir_entries = self._build_directory()
        dpad = (-len(dir_entries)) % ssize
        if dpad: dir_entries += b'\x00' * dpad
        dir_sectors = len(dir_entries) // ssize

        mfat = b''
        if num_mini:
            for i in range(num_mini):
                mfat += struct.pack('<I', 0xFFFFFFFE if i == num_mini-1 else i+1)
        mfat += b'\xff\xff\xff\xff' * (ssize//4 - num_mini)
        mfat = mfat[:ssize]

        sidx_fat = 1
        sidx_mfat = 2
        sidx_dir_start = 3
        sidx_ms_start = sidx_dir_start + dir_sectors
        sidx_lg_start = sidx_ms_start + num_ms_sectors
        total = sidx_lg_start + num_large
        fat = []
        for s in range(total):
            if s == sidx_fat:
                fat.append(0xFFFFFFFE)
            elif s == sidx_mfat:
                fat.append(0xFFFFFFFE)
            elif sidx_dir_start <= s < sidx_dir_start + dir_sectors:
                fat.append(0xFFFFFFFE if s == sidx_dir_start + dir_sectors - 1 else s+1)
            elif sidx_ms_start <= s < sidx_ms_start + num_ms_sectors:
                fat.append(0xFFFFFFFE if s == sidx_ms_start + num_ms_sectors - 1 else s+1)
            elif sidx_lg_start <= s < sidx_lg_start + num_large:
                fat.append(0xFFFFFFFE if s == sidx_lg_start + num_large - 1 else s+1)
            else:
                fat.append(0xFFFFFFFF)
        fat_bytes = b''
        for e in fat:
            fat_bytes += struct.pack('<I', e)
        fat_bytes = fat_bytes.ljust(ssize, b'\xFF')  # pad to sector size, not truncate

        hdr = struct.pack('<8s', b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1')
        hdr += struct.pack('<16s', b'\x00'*16)
        hdr += struct.pack('<H', 0x003E)
        hdr += struct.pack('<H', 0x0003)
        hdr += struct.pack('<H', 0xFFFE)
        hdr += struct.pack('<H', 9)
        hdr += struct.pack('<H', 6)
        hdr += b'\x00'*6
        hdr += struct.pack('<I', dir_sectors)
        hdr += struct.pack('<I', 1)
        hdr += struct.pack('<I', sidx_dir_start)
        hdr += struct.pack('<I', 0)
        hdr += struct.pack('<I', MINI_CUTOFF)
        hdr += struct.pack('<I', sidx_mfat)
        hdr += struct.pack('<I', 1 if mfat else 0)
        fat_sid = sidx_fat  # nro de sector donde está la FAT
        difat_entries = [0xFFFFFFFF] * 109
        difat_entries[0] = fat_sid  # la primera entrada FAT está en sector 1
        num_difat_sectors = 0  # no hay sectores DIFAT adicionales
        hdr += struct.pack('<I', 0xFFFFFFFE)  # no hay DIFAT adicional
        hdr += struct.pack('<I', num_difat_sectors)
        hdr += struct.pack('<109I', *difat_entries)
        hdr += b'\x00' * (ssize - len(hdr))

        buf = hdr + fat_bytes + mfat + dir_entries + ms_pad + large_content
        return buf

    def _build_directory(self):
        """Build directory with proper hierarchical tree (root→top-level, VBA→children)."""
        # Separate streams by hierarchy level
        top_streams = []
        vba_streams = []
        for path, data in self.streams.items():
            if len(path) == 1:
                top_streams.append((path, data))
            elif len(path) >= 2 and path[0] == 'VBA':
                vba_streams.append((path, data))
        top_streams.sort(key=lambda x: x[0])
        vba_streams.sort(key=lambda x: x[0])

        entries = []

        def mk_entry(name, stype, data=None):
            u = (name + '\x00').encode('utf-16-le')
            if len(u) > 64:
                u = u[:62] + b'\x00\x00'
            e = bytearray(u.ljust(64, b'\x00'))
            e += struct.pack('<H', len(u))
            if stype == 'root':
                e += struct.pack('<B', 0x05)  # STGTY_ROOT
            elif stype == 'storage' or stype is True:
                e += struct.pack('<B', 0x01)  # STGTY_STORAGE
            else:
                e += struct.pack('<B', 0x02)  # STGTY_STREAM
            e += struct.pack('<B', 0x01)
            e += struct.pack('<I', 0xFFFFFFFF)  # left (sibling prev)
            e += struct.pack('<I', 0xFFFFFFFF)  # right (sibling next)
            e += struct.pack('<I', 0xFFFFFFFF)  # child
            e += struct.pack('<16s', b'\x00'*16)
            e += struct.pack('<I', 0)
            e += struct.pack('<Q', 0)  # creation time
            e += struct.pack('<Q', 0)  # modified time
            is_stream = stype not in ('root', 'storage')
            if is_stream and data is not None:
                dl = len(data)
                path_key = None
                for p in self.mini_offsets:
                    if p[-1] == name or (len(p)==2 and p[1]==name):
                        path_key = p
                        break
                sid = self.mini_offsets.get(path_key, 0) // MINI_SECTOR_SIZE if path_key else 0
                e += struct.pack('<I', sid)
                e += struct.pack('<I', dl & 0xFFFFFFFF)  # size low
                e += struct.pack('<I', (dl >> 32) & 0xFFFFFFFF)  # size high
            else:
                e += struct.pack('<I', 0)
                e += struct.pack('<I', 0)
                e += struct.pack('<I', 0)
            return bytes(e)

        # 0: Root (type 5 = STGTY_ROOT)
        entries.append(mk_entry('Root Entry', 'root'))

        # 1..N: top-level entries
        for path, data in top_streams:
            entries.append(mk_entry(path[0], False, data))

        # N+1: VBA storage
        vba_storage_idx = len(entries)
        entries.append(mk_entry('VBA', 'storage'))

        # N+2..: VBA child streams
        vba_first_child = len(entries)
        for path, data in vba_streams:
            entries.append(mk_entry(path[1], False, data))

        # Link top-level siblings
        top_indices = list(range(1, vba_storage_idx + 1))  # entries 1..vba_storage_idx
        for i, idx in enumerate(top_indices):
            ba = bytearray(entries[idx])
            # left (offset 68-71), right (offset 72-75)
            ba[68:72] = struct.pack('<I', top_indices[i-1] if i > 0 else 0xFFFFFFFF)
            ba[72:76] = struct.pack('<I', top_indices[i+1] if i < len(top_indices)-1 else 0xFFFFFFFF)
            entries[idx] = bytes(ba)

        # Link VBA's child chain
        if vba_streams:
            vba_child_indices = list(range(vba_first_child, len(entries)))
            for i, idx in enumerate(vba_child_indices):
                ba = bytearray(entries[idx])
                ba[68:72] = struct.pack('<I', vba_child_indices[i-1] if i > 0 else 0xFFFFFFFF)
                ba[72:76] = struct.pack('<I', vba_child_indices[i+1] if i < len(vba_child_indices)-1 else 0xFFFFFFFF)
                entries[idx] = bytes(ba)
            # VBA's child = first VBA child
            ba = bytearray(entries[vba_storage_idx])
            ba[76:80] = struct.pack('<I', vba_first_child)
            entries[vba_storage_idx] = bytes(ba)

        # Root's child = first top-level entry (PROJECT)
        ba = bytearray(entries[0])
        ba[76:80] = struct.pack('<I', 1 if top_streams else 0xFFFFFFFF)
        entries[0] = bytes(ba)

        return b''.join(entries)
