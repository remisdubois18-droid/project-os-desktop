/**
 * BAO-2 (D-259) — historique d'un changement de parent dans la fiche (UC-16) : « Parent : A-3 → A-7 », « (aucun) » pour
 * la racine, jamais un identifiant ; les autres phrases de `describeItemEvent` ne changent pas.
 */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { parentChangeText, parentRefsOf } from '../../src/renderer/features/projects/wbs/wbs-history';

const def: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.simple',
  version: '1.3.0',
  name: 'Méthode simple',
  description: '',
  projectFields: [],
  objectTypes: [{ key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: [{ key: 'note', label: 'Note', type: 'text' }], workflow: 'wf' }],
  workflows: [{ key: 'wf', label: 'Cycle', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }] }],
  phases: [],
  views: [],
} as MethodDefinition;
const method = { key: 'builtin.simple', version: '1.3.0', name: 'Méthode simple', definition: def } as MethodVersionRecord;
const ID_A = '0193a1b2-0000-7000-8000-000000000003';
const ID_B = '0193a1b2-0000-7000-8000-000000000007';
const ev = (over: Partial<HistoryEvent>): HistoryEvent => ({
  seq: 1, id: 'ev', at: '2026-11-19T10:00:00Z', actorId: 'u', actorName: 'Lou', projectId: 'p', entityKind: 'item', entityId: 'i',
  action: 'updated', changes: [], data: null, correlationId: null, ...over,
});
const type = def.objectTypes[0];

describe('BAO-2 — historique du parent', () => {
  it('écrit les références, « (aucun) » pour la racine, jamais un identifiant', () => {
    const moved = ev({ changes: [{ field: 'parentId', before: ID_A, after: ID_B }], data: { ref: 'A-1', parentRefs: { before: 'A-3', after: 'A-7' } } });
    expect(describeItemEvent(moved, type, method, 'action')).toBe('Parent : A-3 → A-7');
    const first = ev({ changes: [{ field: 'parentId', before: null, after: ID_B }], data: { ref: 'A-1', parentRefs: { before: null, after: 'A-7' } } });
    expect(describeItemEvent(first, type, method, 'action')).toBe('Parent : (aucun) → A-7');
    const root = ev({ changes: [{ field: 'parentId', before: ID_A, after: null }], data: { ref: 'A-1', parentRefs: { before: 'A-3', after: null } } });
    expect(describeItemEvent(root, type, method, 'action')).toBe('Parent : A-3 → (aucun)');
    // Référence manquante (événement d'une forme inattendue) : jamais l'identifiant.
    const bare = ev({ changes: [{ field: 'parentId', before: ID_A, after: ID_B }], data: { ref: 'A-1' } });
    const text = describeItemEvent(bare, type, method, 'action');
    expect(text).toBe('Parent : (élément inconnu) → (élément inconnu)');
    for (const t of [text, describeItemEvent(moved, type, method, 'action')]) expect(t).not.toMatch(/0193a1b2|parentId/);
  });

  it('les autres changements gardent leur phrase', () => {
    const titre = ev({ changes: [{ field: 'title', before: 'Un', after: 'Deux' }, { field: 'fields.note', before: null, after: 'x' }], data: { ref: 'A-1' } });
    expect(describeItemEvent(titre, type, method, 'action')).toBe('Titre : Un → Deux ; Note : (vide) → x');
  });

  it('aides pures : parentRefsOf tolère une forme fausse ; parentChangeText', () => {
    expect(parentRefsOf(null)).toBeNull();
    expect(parentRefsOf({ parentRefs: 'x' })).toBeNull();
    expect(parentRefsOf({ parentRefs: { before: 3, after: 'A-2' } })).toEqual({ before: null, after: 'A-2' });
    expect(parentChangeText({ before: null, after: null }, null)).toBe('Parent : (aucun) → (aucun)');
  });
});
