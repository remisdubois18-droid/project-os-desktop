import { describe, expect, it } from 'vitest';
import { accessCellDisplay, accessMappingDiagnostics, accessTable, parseAccessResult, type AccessCell, type AccessResult } from '../../src/core/imports/access';
import type { ImportColumn, ImportTargetOption } from '../../src/core/contracts/api/imports';
const fixture = (cells: AccessCell[], dataType = 'TEXT'): AccessResult => ({ protocol: 1, engineVersion: '5.0.3', fileFormat: 'V2010', tables: [{ name: 'T', kind: 'local', selectable: true }], table: 'T', columns: [{ index: 0, name: 'C', dataType, nullable: true, calculated: false, hyperlink: false, supported: true }], rows: cells.map((c, index) => ({ index, cells: [c] })), diagnostics: [] });
const columns: ImportColumn[] = [{ index: 0, header: 'C', target: 'field:n', suggested: '', samples: [] }];
const target = (fieldType: ImportTargetOption['fieldType']): ImportTargetOption[] => [{ key: 'field:n', kind: 'field', label: 'C', fieldType, required: false, values: [] }];
describe('Access interchange and loss checks', () => {
  it('retains NULL, empty text, spaces and rows with no values', () => {
    const r = parseAccessResult(fixture([null, { kind: 'text', value: '' }, { kind: 'text', value: '  ' }]), 'export-table');
    expect(accessTable(r).rows).toHaveLength(3);
    expect(r.rows.map((r) => accessCellDisplay(r.cells[0]!))).toEqual(['NULL (valeur absente)', 'Texte vide ("")', 'Espaces (2)']);
    expect(accessMappingDiagnostics(r, columns, target('text'), { mapping: ['field:n'] }).map((d) => d.code)).toEqual(['EMPTY_TEXT_LOSS', 'WHITESPACE_LOSS']);
  });
  it.each([
    ['decimal', '1234.5678', 'MONEY', false], ['decimal', '0.10000000', 'NUMERIC', false],
    ['decimal', '12345678901234567890.12345678', 'NUMERIC', true], ['integer', '9007199254740993', 'BIG_INT', true],
    ['integer', '255', 'BYTE', false], ['integer', '9007199254740992', 'BIG_INT', true],
  ] as const)('%s %s: precision loss=%s', (kind, value, type, lossy) => {
    const r = parseAccessResult(fixture([{ kind, value }], type), 'export-table');
    expect(accessMappingDiagnostics(r, columns, target('number'), { mapping: ['field:n'] }).length > 0).toBe(lossy);
    expect(accessMappingDiagnostics(r, columns, target('text'), { mapping: ['field:n'] })).toEqual([]);
  });
  it('rejects even a subsecond after midnight for a date target', () => {
    const r = fixture([{ kind: 'local-datetime', value: '2024-02-29T00:00:00.0000001' }], 'EXT_DATE_TIME');
    expect(accessMappingDiagnostics(r, columns, target('date'), { mapping: ['field:n'] })[0]?.code).toBe('DATETIME_LOSS');
    expect(accessMappingDiagnostics(r, columns, target('text'), { mapping: ['field:n'] })).toEqual([]);
  });
  it('requires an explicit exclusion, never treating an automatic unmatched column as consent', () => {
    const r = fixture([{ kind: 'text', value: 'Fictif' }]);
    const unmapped = [{ ...columns[0]!, target: '' }];
    expect(accessMappingDiagnostics(r, unmapped, [], {})[0]?.code).toBe('EXCLUSION_REQUIRED');
    expect(accessMappingDiagnostics(r, unmapped, [], { mapping: [''] })).toEqual([]);
  });
  it.each([
    (r: AccessResult) => { r.rows[0]!.cells = []; },
    (r: AccessResult) => { r.rows[0]!.index = 1; },
    (r: AccessResult) => { r.columns[0]!.index = 1; },
    (r: AccessResult) => { r.tables[0]!.kind = 'linked'; },
    (r: AccessResult) => { r.rows[0]!.cells[0] = { kind: 'excluded', value: '' }; },
    (r: AccessResult) => { r.rows[0]!.cells[0] = { kind: 'integer', value: '12' }; },
    (r: AccessResult) => { r.table = 'Other'; },
  ])('rejects malformed or inconsistent output %#', (mutate) => {
    const r = fixture([{ kind: 'text', value: 'value' }]); mutate(r);
    expect(() => parseAccessResult(r, 'export-table')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
  it('rejects legacy wrong-protocol and partial JSON shapes', () => {
    expect(() => parseAccessResult({ protocol: 2 }, 'tables')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
    expect(() => parseAccessResult({ ...fixture([]), rows: [] }, 'tables')).toThrow(expect.objectContaining({ details: { reason: 'PROTOCOL_INVALID' } }));
  });
});
