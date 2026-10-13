#!/usr/bin/env python3
"""Write deterministic, entirely authored MS-ONESTORE/MS-ONE test sections.

This is a fixture serializer, not a parser, importer or general export API.
No third-party .one bytes are inputs. All identifiers, dates and text below are fictional.
References: MS-ONESTORE 2.3 (header/log), 2.4 (FileNodeList), 2.5 (nodes),
2.6 (property sets); MS-ONE 2.2 (object graph) and 2.3 (properties).
"""
from pathlib import Path
import argparse
import hashlib
import json
import struct
import uuid
import zlib

U8 = lambda n: struct.pack('<B', n)
U16 = lambda n: struct.pack('<H', n)
U32 = lambda n: struct.pack('<I', n)
U64 = lambda n: struct.pack('<Q', n)
GUID = lambda n: uuid.UUID(int=0x12345678000040008000000000000000 + n).bytes_le
EX = lambda n: GUID(n) + U32(1)
CID = lambda n: U32((n << 8) | 1)
NIL = U64(0xffffffffffffffff) + U32(0)
STAMP = 134046144000000000  # authored constant: 2025-10-13 UTC, FILETIME
TIME = 1444780800  # authored constant; no machine/user metadata

# Property identifiers from MS-ONE 2.3, including their encoded property types.
P = {
    'children': 0x24001C20, 'contents': 0x24001C1F, 'structure': 0x24001D5F,
    'spaces': 0x2C001D63, 'guid': 0x1C001C30, 'created': 0x18001C65,
    'modified': 0x14001D7A, 'childLevel': 0x0C001C03, 'indent': 0x1C001C12,
    'authorOriginal': 0x20001D78, 'authorRecent': 0x20001D79,
    'text': 0x1C001C22, 'level': 0x14001DFF, 'displayName': 0x1C00349B,
    'schemaRead': 0x14001D82, 'schemaWrite': 0x1400348B,
    'offsetX': 0x14001C14, 'offsetY': 0x14001C15, 'created32': 0x14001D09,
    'author': 0x1C001D75, 'style': 0x2000342C, 'rows': 0x14001D57, 'columns': 0x14001D58,
}
J = {'section': 0x60007, 'sectionMeta': 0x20031, 'series': 0x60008,
     'manifest': 0x60037, 'page': 0x6000B, 'pageMeta': 0x20030,
     'outline': 0x6000C, 'element': 0x6000D, 'text': 0x6000E, 'title': 0x6002C,
     'author': 0x120001, 'ink': 0x60014, 'style': 0x12004D, 'table': 0x60022, 'row': 0x60023, 'cell': 0x60024}


def props(values):
    """Serialize the deliberately small property types used by these witnesses."""
    ids, payload, object_ids, space_ids = [], [], [], []
    for name, value in values:
        prop = P[name] if isinstance(name, str) else name
        ids.append(U32(prop))
        kind = (prop >> 26) & 31
        if kind == 3:
            payload.append(U8(value))
        elif kind == 5:
            payload.append(U32(value & 0xffffffff))
        elif kind == 6:
            payload.append(U64(value))
        elif kind == 7:
            data = value.encode('utf-16-le') if isinstance(value, str) else value
            payload.append(U32(len(data)) + data)
        elif kind == 8:
            object_ids.append(CID(value))
        elif kind == 9:
            object_ids.extend(CID(v) for v in value)
            payload.append(U32(len(value)))
        elif kind == 11:
            space_ids.extend(CID(v) for v in value)
            payload.append(U32(len(value)))
        else:
            raise ValueError(('fixture type unsupported', name, kind))
    streams = U32(len(object_ids) | (0 if space_ids else 0x80000000)) + b''.join(object_ids)
    if space_ids:
        streams += U32(len(space_ids)) + b''.join(space_ids)
    return streams + U16(len(ids)) + b''.join(ids) + b''.join(payload), bool(object_ids), bool(space_ids)


class Section:
    def __init__(self):
        self.data = bytearray(1024)
        self.allocations = []
        self.lists = []
        self.spaces = []
        self.next_object = 1

    def append(self, data, kind):
        while len(self.data) % 8:
            self.data.append(0)
        offset = len(self.data)
        self.data.extend(data)
        self.allocations.append({'offset': offset, 'bytes': len(data), 'kind': kind})
        return U64(offset) + U32(len(data))

    @staticmethod
    def node(tag, payload=b'', reference=None, base=0):
        body = (reference or b'') + payload
        return U32(tag | ((4 + len(body)) << 10) | (base << 27)) + body

    def fragment(self, nodes):
        list_id = 0x10 + len(self.lists)
        self.lists.append((list_id, len(nodes)))
        return self.append(U64(0xA4567AB1F5F7F4C4) + U32(list_id) + U32(0)
                           + b''.join(nodes) + NIL + U64(0x8BC215C38233BA4B), 'file-node-list')

    def obj(self, objects, kind, values):
        identity = self.next_object
        self.next_object += 1
        objects.append((identity, J.get(kind, kind), values))
        return identity

    def element(self, objects, contents):
        return self.obj(objects, 'element', [('modified', TIME), ('created32', TIME), ('childLevel', 0),
                        ('contents', contents), ('authorOriginal', self.author), ('authorRecent', self.author)])

    def rich(self, objects, text):
        style = self.obj(objects, 'style', [])
        return self.obj(objects, 'text', [('modified', TIME), ('text', text), ('style', style)])

    def outline(self, objects, texts, table=False):
        elements = []
        for text in texts:
            rich = self.rich(objects, text)
            # Every author reference resolves to the same fictional object within this page.
            elements.append(self.element(objects, [rich]))
        if table:
            rows = []
            for values in [['Cellule A1 : été', 'Cellule B1 : 42'], ['Cellule A2 : Ω', 'Cellule B2 : fin']]:
                cells = []
                for value in values:
                    element = self.element(objects, [self.rich(objects, value)])
                    cells.append(self.obj(objects, 'cell', [('modified', TIME), ('children', [element]),
                                  ('indent', b'\x01\x00\x00\x00' + struct.pack('<f', 0.0))]))
                rows.append(self.obj(objects, 'row', [('modified', TIME), ('children', cells)]))
            tid = self.obj(objects, 'table', [('modified', TIME), ('children', rows), ('rows', 2), ('columns', 2)])
            elements.append(self.element(objects, [tid]))
        return self.obj(objects, 'outline', [('modified', TIME), ('childLevel', 0),
                        ('indent', b'\x01\x00\x00\x00' + struct.pack('<f', 0.0)), ('children', elements)])

    def page(self, index, title, paragraphs, level=0, table=False, special=None):
        space = 1000 + index
        objects = []
        self.author = self.obj(objects, 'author', [('author', 'Auteur fictif Project OS')])
        heading = self.outline(objects, [title])
        title_node = self.obj(objects, 'title', [('modified', TIME), ('children', [heading]),
                              ('offsetX', 0), ('offsetY', 0)])
        body = self.outline(objects, paragraphs, table)
        children = [body]
        if special == 'ink':
            children.append(self.obj(objects, 'ink', [('modified', TIME)]))
        if special == 'unknown':
            children.append(self.obj(objects, 'style', []))
        if special == 'warning':
            # Missing a required CreationTimeStamp is a real upstream warning, never fabricated JSON.
            for _, kind, values in objects:
                if kind == J['element']:
                    values[:] = [(key, value) for key, value in values if key != 'created32']
                    break
        page = self.obj(objects, 'page', [('modified', TIME), ('children', children), ('structure', [title_node])])
        manifest = self.obj(objects, 'manifest', [('contents', [page])])
        metadata = self.obj(objects, 'pageMeta', [('guid', GUID(space)), ('created', STAMP), ('level', level)])
        self.spaces.append((space, objects, manifest, metadata))
        return space

    def finish(self, page_spaces, filename):
        objects = []
        series = self.obj(objects, 'series', [('guid', GUID(8000)), ('spaces', page_spaces), ('created', STAMP)])
        section = self.obj(objects, 'section', [('guid', GUID(9000)), ('created', STAMP), ('children', [series])])
        metadata = self.obj(objects, 'sectionMeta', [('schemaRead', 0x00000014), ('schemaWrite', 0x00000014),
                            ('displayName', 'Section fictive Project OS')])
        self.spaces.insert(0, (9000, objects, section, metadata))
        all_ids = [s[0] for s in self.spaces] + [o[0] for s in self.spaces for o in s[1]]
        root_nodes = [self.node(0x004, EX(9000))]
        for space, objects, content_id, metadata_id in self.spaces:
            group_id = 20000 + space
            group = [self.node(0x0B4, EX(group_id)), self.node(0x022)]
            group += [self.node(0x024, U32(i) + GUID(i)) for i in all_ids]
            group.append(self.node(0x028))
            for identity, jcid, values in objects:
                data, oid, osid = props(values)
                ref = self.append(data, 'properties')
                group.append(self.node(0x0A4, CID(identity) + U32(jcid) + U8(int(oid) | int(osid) << 1) + U8(1), ref, 1))
            group.append(self.node(0x0B8))
            group_ref = self.fragment(group)
            revision = [self.node(0x014, EX(space) + U32(1)),
                        self.node(0x01E, EX(10000 + space) + bytes(20) + U32(1) + U16(0)),
                        self.node(0x0B0, EX(group_id), group_ref, 2),
                        self.node(0x05A, EX(content_id) + U32(1)),
                        self.node(0x05A, EX(metadata_id) + U32(2)), self.node(0x01C)]
            rev_ref = self.fragment(revision)
            space_ref = self.fragment([self.node(0x00C, EX(space)), self.node(0x010, reference=rev_ref, base=2)])
            root_nodes.append(self.node(0x008, EX(space), space_ref, 2))
        root_ref = self.fragment(root_nodes)
        entries = b''.join(U32(i) + U32(n) for i, n in self.lists)
        # MS-ONESTORE 2.3.3.2: sentinel after the transaction entries, with their CRC.
        log_ref = self.append(entries + U32(1) + U32(zlib.crc32(entries)) + NIL, 'transaction-log')
        header = bytearray(1024)
        header[:16] = uuid.UUID('7b5c52e4-d88c-4da7-aeb1-5378d02996d3').bytes_le
        header[16:32] = GUID(30000)
        header[32:48] = uuid.UUID('00000000-0000-0000-0000-000000000000').bytes_le
        header[48:64] = uuid.UUID('109add3f-911b-49f5-a5d0-1791edc8aed8').bytes_le
        struct.pack_into('<IIII', header, 64, 0x2A, 0x2A, 0x2A, 0x2A)
        struct.pack_into('<I', header, 96, 1)
        # Legacy log/root references MUST be fcrNil; standalone section has no ancestor.
        header[88:96] = U32(0xffffffff) + U32(0)
        header[112:120] = U32(0xffffffff) + U32(0)
        header[144:148] = U32(zlib.crc32((filename + '\0').encode('utf-16-le')))
        header[148:160] = NIL
        header[160:172] = log_ref
        header[172:184] = root_ref
        header[184:196] = NIL
        header[196:204] = U64(len(self.data))
        header[212:228] = GUID(30002)
        header[228:236] = U64(1)
        header[236:252] = GUID(30003)
        self.data[:1024] = header
        return bytes(self.data)


def generate(out):
    out.mkdir(parents=True, exist_ok=True)
    fixtures = {
        'probe': [('Sonde fictive', ['Été à vélo — 42.'], 0)],
        'multipage': [('Page fictive une', ['Élève, café, Ω, 日本語, 😀.', '<script>Texte littéral</script>'], 0),
                              ('Page fictive deux', ['Deuxième page : aucune donnée personnelle.'], 1)],
        'table': [('Tableau fictif', ['Avant le tableau.'], 0)],
        'unsupported-ink': [('Encre fictive', ['Ce texte ne doit pas être livré seul.'], 0)],
        'unsupported-unknown': [('Objet inconnu fictif', ['Refus atomique attendu.'], 0)],
        'unsupported-warning': [('Avertissement fictif', ['Refus atomique attendu.'], 0)],
        'page-levels': [('Niveau négatif fictif', ['Métadonnée exacte.'], -1),
                        ('Grand niveau fictif', ['Pas une profondeur CSS.'], 2147483647)],
    }
    manifest = []
    for name, pages in fixtures.items():
        writer = Section()
        spaces = [writer.page(i, title, texts, level, name == 'table', name.removeprefix('unsupported-') if name.startswith('unsupported-') else None) for i, (title, texts, level) in enumerate(pages)]
        data = writer.finish(spaces, name + '.one')
        expected = {'pages': [{'index': i, 'level': level, 'blocks': [{'kind': 'paragraph', 'text': t} for t in [title, *texts]]}
                              for i, (title, texts, level) in enumerate(pages)]}
        if name == 'table':
            expected['pages'][0]['blocks'] += [{'kind': 'paragraph', 'text': t} for t in
                ['Cellule A1 : été', 'Cellule B1 : 42', 'Cellule A2 : Ω', 'Cellule B2 : fin']]
        pages_out = expected['pages']
        losses = [{'kind': 'RICH_FORMATTING_NOT_RENDERED', 'count': 1}]
        if name == 'table':
            losses.append({'kind': 'TABLE_LAYOUT_FLATTENED', 'count': 1, 'pageIndex': 0})
        expected = {'protocol': 'project-os-one/1', 'ok': True, 'pages': pages_out, 'losses': losses,
                    'stats': {'inputBytes': len(data), 'pages': len(pages_out),
                              'blocks': sum(len(p['blocks']) for p in pages_out),
                              'textBytes': sum(len(b['text'].encode()) for p in pages_out for b in p['blocks'])}}
        if name.startswith('unsupported-'):
            kind = {'ink': 'INK_NOT_RENDERED', 'unknown': 'UNKNOWN_CONTENT', 'warning': 'PARSER_WARNING_DETAILS_WITHHELD'}[name.removeprefix('unsupported-')]
            loss = {'kind': kind, 'count': 1}
            if not name.endswith('warning'):
                loss['pageIndex'] = 0
            expected = {'protocol': 'project-os-one/1', 'ok': False, 'error': {'code': 'UNSUPPORTED_CONTENT'}, 'losses': [loss]}
        (out / (name + '.one')).write_bytes(data)
        (out / (name + '.expected.json')).write_text(json.dumps(expected, ensure_ascii=False, indent=2) + '\n')
        manifest.append({'file': name + '.one', 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data),
                         'allocations': writer.allocations})
    (out / 'generated-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps([{k: row[k] for k in ['file', 'bytes', 'sha256']} for row in manifest]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, required=True)
    generate(parser.parse_args().out)
