/** Synchronisation refaite en cours de choix (UC-39, connecteurs-10) : quels choix restent, lesquels sont à refaire. */
import { describe, expect, it } from 'vitest';
import type { ConnectorFieldChange, ConnectorSyncRow, SyncChoices } from '../../src/core/contracts/api/connectors';
import { countChoices, keepSyncChoices } from '../../src/renderer/features/connectors/sync-choices';

const change = (over: Partial<ConnectorFieldChange> = {}): ConnectorFieldChange => ({ target: 'field:echeance', label: 'Échéance', master: 'project', base: '10/10/2026', project: '12/10/2026', file: '20/10/2026', result: '', direction: 'conflict', conflictId: 'item:a1|field:echeance', resolution: 'file', note: null, ...over });
const row = (over: Partial<ConnectorSyncRow> = {}): ConnectorSyncRow => ({ id: 'line:4', kind: 'new_in_file', line: 4, itemId: null, ref: null, title: 'Former les agents', status: 'skip', changes: [], state: null, decision: 'skip', allowed: ['create', 'skip'], errors: [], warnings: [], decisionTaken: false, ...over });
const read = (...rows: ConnectorSyncRow[]) => ({ first: false, rows, problems: [] as string[] });
const conflict = (over: Partial<ConnectorFieldChange> = {}) => row({ id: 'item:a1', kind: 'linked', line: 2, itemId: 'a1', ref: 'A-1', title: 'Choisir', status: 'update', decision: null, allowed: [], changes: [change(over)] });
const none = { rows: {}, conflicts: {} };

describe('choix gardés d’une analyse à la suivante', () => {
  const chosen: SyncChoices = { rows: { 'line:4': 'skip' }, conflicts: { 'item:a1|field:echeance': 'file' } };

  it('lignes identiques : tout est gardé, même si un objet suivi a changé de ligne', () => {
    expect(keepSyncChoices(read(conflict(), row()), read(conflict(), row()), chosen)).toEqual({ choices: chosen, redo: 0 });
    expect(keepSyncChoices(read(conflict(), row()), read({ ...conflict(), line: 3 }, row()), chosen)).toEqual({ choices: chosen, redo: 0 });
  });

  it('valeur changée : le choix de cette ligne revient à la proposition et se compte ; les autres restent', () => {
    expect(keepSyncChoices(read(conflict(), row()), read(conflict({ file: '21/10/2026' }), row()), chosen)).toEqual({ choices: { rows: { 'line:4': 'skip' }, conflicts: {} }, redo: 1 });
    expect(keepSyncChoices(read(conflict(), row()), read(conflict(), row({ title: 'Former les équipes' })), chosen)).toEqual({ choices: { rows: {}, conflicts: chosen.conflicts }, redo: 1 });
  });

  it('ligne nouvelle qui n’est plus à sa place : son choix ne passe ni à une autre ligne, ni sous silence', () => {
    // Une ligne insérée au-dessus : la 4 est une autre ligne, celle qui était ignorée est passée en 5.
    const moved = [row({ title: 'Ajoutée au-dessus' }), row({ id: 'line:5', line: 5 })];
    expect(keepSyncChoices(read(row()), read(...moved), { rows: { 'line:4': 'skip' } })).toEqual({ choices: none, redo: 1 });
    expect(keepSyncChoices(read(row()), read(), { rows: { 'line:4': 'skip' } })).toEqual({ choices: none, redo: 1 });
  });

  it('objet disparu, ou ligne jamais choisie : rien à refaire', () => {
    expect(keepSyncChoices(read(conflict()), read(), { conflicts: chosen.conflicts })).toEqual({ choices: none, redo: 0 });
    expect(keepSyncChoices(read(conflict(), row()), read(conflict({ file: '21/10/2026' })), {})).toEqual({ choices: none, redo: 0 });
  });

  it('lecture empêchée : les choix attendent ; première synchronisation faite entre-temps : tout est à refaire', () => {
    expect(keepSyncChoices(read(row()), { first: false, rows: [], problems: ['Outil injoignable.'] }, chosen)).toEqual({ choices: chosen, redo: 0 });
    expect(keepSyncChoices({ ...read(row()), first: true }, read(row()), { rows: { 'line:4': 'skip' } })).toEqual({ choices: none, redo: 1 });
  });

  it('nombre de choix', () => {
    expect([countChoices({}), countChoices(chosen)]).toEqual([0, 2]);
  });
});
