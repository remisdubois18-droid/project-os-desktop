#!/usr/bin/env python3
"""External fixture qualification only; never installed/imported by the product.

Requires an independently acquired Aspose.Note-FOSS-for-Python checkout, pinned
below. This script never downloads a reader or any user document.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
import uuid
import zlib

args = argparse.ArgumentParser()
args.add_argument('--independent-reader', type=Path, required=True)
args.add_argument('--fixtures', type=Path, required=True)
opt = args.parse_args()
revision = subprocess.check_output(['git', '-C', str(opt.independent_reader), 'rev-parse', 'HEAD'], text=True).strip()
assert revision == '0fd1cf7bcadb279a6dd73ddcba3d5241376badd3'
sys.path.insert(0, str(opt.independent_reader / 'src'))
from aspose.note import Document, RichText, Table  # noqa: E402, research-only dependency

assert zlib.crc32('Example.one\0'.encode('utf-16-le')) == 0xCEBE8422
rows = json.loads((opt.fixtures / 'generated-manifest.json').read_text())
results = []
for witness in rows:
    file = opt.fixtures / witness['file']
    data = file.read_bytes()
    assert len(data) == witness['bytes']
    assert hashlib.sha256(data).hexdigest() == witness['sha256']
    assert data[:16] == uuid.UUID('7b5c52e4-d88c-4da7-aeb1-5378d02996d3').bytes_le
    assert data[32:48] == bytes(16)
    assert struct.unpack_from('<IIII', data, 64) == (42, 42, 42, 42)
    assert data[88:96] == data[112:120] == struct.pack('<II', 0xffffffff, 0)
    assert data[127] == 0 and data[128:144] == bytes(16)
    assert struct.unpack_from('<I', data, 144)[0] == zlib.crc32((file.name + '\0').encode('utf-16-le'))
    assert struct.unpack_from('<Q', data, 196)[0] == len(data)
    assert data[252:280] == bytes(28) and data[296:1024] == bytes(728)
    previous = 1024
    list_counts = {}
    for allocation in witness['allocations']:
        start, size = allocation['offset'], allocation['bytes']
        assert start >= previous and start % 8 == 0 and start + size <= len(data)
        assert data[previous:start] == bytes(start - previous)
        previous = start + size
        if allocation['kind'] == 'file-node-list':
            assert struct.unpack_from('<Q', data, start)[0] == 0xA4567AB1F5F7F4C4
            assert struct.unpack_from('<Q', data, start + size - 8)[0] == 0x8BC215C38233BA4B
            assert data[start + size - 20:start + size - 8] == struct.pack('<QI', 0xffffffffffffffff, 0)
            cursor, count = start + 16, 0
            while cursor < start + size - 20:
                header = struct.unpack_from('<I', data, cursor)[0]
                node_size = (header >> 10) & 0x1fff
                assert node_size >= 4 and cursor + node_size <= start + size - 20
                cursor += node_size
                count += 1
            assert cursor == start + size - 20
            list_counts[struct.unpack_from('<I', data, start + 8)[0]] = count
    assert previous == len(data)
    offset, size = struct.unpack_from('<QI', data, 160)
    entries = data[offset:offset + size - 20]
    assert dict(struct.iter_unpack('<II', entries)) == list_counts
    assert struct.unpack_from('<II', data, offset + len(entries)) == (1, zlib.crc32(entries))
    expected = json.loads(file.with_suffix('.expected.json').read_text())
    if expected['ok']:
        doc = Document(str(file))
        assert len(list(doc)) == len(expected['pages'])
        # This reader resolves the full object/revision graph rather than scanning strings.
        text = [node.Text for node in doc.GetChildNodes(RichText)]
        assert text == [block['text'] for page in expected['pages'] for block in page['blocks']]
        tables = doc.GetChildNodes(Table)
        if file.stem == 'table':
            assert len(tables) == 1
            cells = [[[value.Text for value in cell.GetChildNodes(RichText)] for cell in row] for row in tables[0]]
            assert cells == [[['Cellule A1 : été'], ['Cellule B1 : 42']], [['Cellule A2 : Ω'], ['Cellule B2 : fin']]]
        else:
            assert not tables
    results.append({'file': file.name, 'structure': 'passed', 'independentText': expected['ok']})
print(json.dumps({'readerRevision': revision, 'witnesses': results}, ensure_ascii=False))
