/**
 * BAO-15, étape 2 — règle pure des dates réelles de fin (`src/core/changes/actual-ends.ts`), sur la méthode « par
 * phases » (workflow des livrables : a_produire todo, en_cours active, valide done…). Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import { actualEndRows, actualEnds, type ActualEndEvent } from '../../src/core/changes/actual-ends';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { stateCategory } from '../../src/core/domain/method-model';
import { phasesMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = phasesMethod;
const livrable = def.objectTypes.find((t) => t.key === 'livrable')!;
const wf = def.workflows.find((w) => w.key === livrable.workflow)!;
const stateOf = (cat: string) => wf.states.find((s) => s.category === cat)!.key;
const DONE = stateOf('done');
const TODO = stateOf('todo');
const ACTIVE = stateOf('active');

const item = (id: string, state: string, fields: Record<string, unknown> = {}, typeKey = 'livrable') => ({ id, ref: id.toUpperCase(), title: id, typeKey, state, fields }) as unknown as Item;
let seq = 0;
const tr = (entityId: string, before: string | null, after: string, at: string, action = 'transitioned'): ActualEndEvent => ({ seq: ++seq, at, action, entityKind: 'item', entityId, changes: [{ field: 'state', before, after }] });

describe('règle de la date réelle', () => {
  it('états de l’essai bien choisis', () => {
    expect([TODO, ACTIVE, DONE].map((s) => stateCategory(def, 'livrable', s))).toEqual(['todo', 'active', 'done']);
  });

  it('dernière entrée dans un état done ; rouvert puis terminé → la dernière date ; rouvert non terminé → rien ; créé terminé → inconnue', () => {
    const items = [item('a', DONE), item('b', DONE), item('c', ACTIVE), item('d', DONE)];
    const events: ActualEndEvent[] = [
      tr('a', TODO, ACTIVE, '2027-01-04T09:00:00.000Z'),
      tr('a', ACTIVE, DONE, '2027-01-08T15:00:00.000Z'),
      tr('b', ACTIVE, DONE, '2027-02-01T10:00:00.000Z'),
      tr('b', DONE, ACTIVE, '2027-02-03T10:00:00.000Z'),
      tr('b', ACTIVE, DONE, '2027-02-10T10:00:00.000Z'),
      tr('c', ACTIVE, DONE, '2027-03-01T10:00:00.000Z'),
      tr('c', DONE, ACTIVE, '2027-03-02T10:00:00.000Z'),
      { seq: ++seq, at: '2027-01-01T10:00:00.000Z', action: 'updated', entityKind: 'item', entityId: 'd', changes: [] },
    ];
    const ends = actualEnds(def, items, events);
    expect(ends.get('a')).toEqual({ kind: 'date', date: '2027-01-08' });
    expect(ends.get('b')).toEqual({ kind: 'date', date: '2027-02-10' });
    expect(ends.has('c')).toBe(false);
    expect(ends.get('d')).toEqual({ kind: 'unknown' });
  });

  it('ordre des événements indifférent ; passage entre deux états done ignoré ; autre élément ou autre genre ignoré', () => {
    const items = [item('a', DONE)];
    const early = tr('a', ACTIVE, DONE, '2027-05-02T10:00:00.000Z');
    const late = tr('a', ACTIVE, DONE, '2027-05-20T10:00:00.000Z'); // numéro d'ordre plus grand : passé en premier dans la liste
    const doneToDone: ActualEndEvent = { seq: ++seq, at: '2027-06-01T10:00:00.000Z', action: 'transitioned', entityKind: 'item', entityId: 'a', changes: [{ field: 'state', before: DONE, after: DONE }] };
    const otherKind: ActualEndEvent = { ...tr('a', ACTIVE, DONE, '2027-07-01T10:00:00.000Z'), entityKind: 'link' };
    const other = tr('z', ACTIVE, DONE, '2027-08-01T10:00:00.000Z');
    expect(actualEnds(def, items, [late, early, doneToDone, otherKind, other]).get('a')).toEqual({ kind: 'date', date: '2027-05-20' });
    expect(actualEnds(def, items, [doneToDone]).get('a')).toEqual({ kind: 'unknown' });
  });

  it('seule une transition compte : un passage à « terminé » par migration de méthode ou par son retour arrière est ignoré', () => {
    const items = [item('a', DONE), item('b', DONE), item('m', DONE)];
    const events: ActualEndEvent[] = [
      tr('a', ACTIVE, DONE, '2027-04-01T10:00:00.000Z'),
      tr('a', ACTIVE, DONE, '2027-04-20T10:00:00.000Z', 'migrated'),
      tr('b', ACTIVE, DONE, '2027-04-02T10:00:00.000Z'),
      tr('b', ACTIVE, DONE, '2027-04-25T10:00:00.000Z', 'migration_reverted'),
      tr('m', ACTIVE, DONE, '2027-04-26T10:00:00.000Z', 'migrated'),
    ];
    const ends = actualEnds(def, items, events);
    expect(ends.get('a')).toEqual({ kind: 'date', date: '2027-04-01' });
    expect(ends.get('b')).toEqual({ kind: 'date', date: '2027-04-02' });
    expect(ends.get('m')).toEqual({ kind: 'unknown' });
  });

  it('ordre : l’instant de l’événement d’abord, le numéro d’ordre local seulement à instant égal', () => {
    const items = [item('a', DONE), item('b', DONE)];
    // Opération rejouée depuis un autre poste : heure de son origine (plus ancienne) sous un numéro local plus grand.
    const original: ActualEndEvent = { ...tr('a', ACTIVE, DONE, '2027-09-20T10:00:00.000Z'), seq: 10 };
    const replayed: ActualEndEvent = { ...tr('a', ACTIVE, DONE, '2027-09-10T10:00:00.000Z'), seq: 20 };
    expect(actualEnds(def, items, [original, replayed]).get('a')).toEqual({ kind: 'date', date: '2027-09-20' });
    expect(actualEnds(def, items, [replayed, original]).get('a')).toEqual({ kind: 'date', date: '2027-09-20' });
    // Même instant : départage par le numéro d'ordre, sans effet sur le jour rendu.
    const sameA: ActualEndEvent = { ...tr('b', ACTIVE, DONE, '2027-10-01T10:00:00.000Z'), seq: 30 };
    const sameB: ActualEndEvent = { ...tr('b', ACTIVE, DONE, '2027-10-01T10:00:00.000Z'), seq: 31 };
    expect(actualEnds(def, items, [sameB, sameA]).get('b')).toEqual({ kind: 'date', date: '2027-10-01' });
  });
});

describe('lignes prévu / réel', () => {
  const items = [
    item('l1', DONE, { echeance: '2027-03-01' }),
    item('l2', DONE, { echeance: '2027-03-10' }),
    item('l3', DONE, {}),
    item('l4', ACTIVE, { echeance: '2027-03-01' }),
    item('c1', 'approuvee', {}, 'changement'),
  ];
  const ends = new Map([
    ['l1', { kind: 'date' as const, date: '2027-03-05' }],
    ['l2', { kind: 'date' as const, date: '2027-03-08' }],
    ['l3', { kind: 'unknown' as const }],
  ]);
  const comparison = { added: [{ id: 'l3' }], changed: [{ id: 'l1', changes: [{ field: 'due', baseline: '2027-02-26' }] }] };
  const gap = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000; // règle factice pour l'essai : jours du calendrier

  it('référence : valeur d’avant si l’échéance a changé, sinon l’actuelle ; ajouté depuis → aucune ; écarts calculés par la règle fournie', () => {
    expect(livrable.roles?.due).toBe('echeance');
    const rows = actualEndRows(def, items, ends, comparison, gap);
    expect(rows.map((r) => r.ref)).toEqual(['L1', 'L2', 'L3']);
    expect(rows[0]).toMatchObject({ baselineDue: '2027-02-26', currentDue: '2027-03-01', actual: { kind: 'date', date: '2027-03-05' }, gapToBaseline: 7, gapToCurrent: 4 });
    expect(rows[1]).toMatchObject({ baselineDue: '2027-03-10', currentDue: '2027-03-10', gapToBaseline: -2, gapToCurrent: -2 });
    expect(rows[2]).toMatchObject({ baselineDue: null, addedSinceBaseline: true, currentDue: null, actual: { kind: 'unknown' }, gapToBaseline: undefined });
  });

  it('sans historique lu : pas de date réelle ; sans référence : colonne vide ; sans calendrier : aucun écart', () => {
    const rows = actualEndRows(def, items, null, null, null);
    expect(rows[0]).toMatchObject({ actual: undefined, hasBaseline: false, baselineDue: null, gapToBaseline: undefined, gapToCurrent: undefined });
    expect(actualEndRows(def, items, ends, comparison, null)[0]!.gapToCurrent).toBeUndefined();
  });
});
