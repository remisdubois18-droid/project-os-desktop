/** Passages annulés (D-605) : le Journal les garde, aucun calcul ne les lit (relevé kanban-2). */
import { describe, expect, it } from 'vitest';
import { actualEnds, type ActualEndEvent } from '../../src/core/changes/actual-ends';
import type { Item } from '../../src/core/contracts/entities';
import { withoutUndoneMoves, type MoveEvent } from '../../src/core/domain/undone-moves';
import { simpleMethod } from '../../src/core/methods/builtin';

const move = (seq: number, entityId = 'a', undo = false): MoveEvent => ({ seq, entityId, action: 'transitioned', data: undo ? { comment: 'Déplacement annulé', undo: true } : null });
const left = (events: MoveEvent[]) => withoutUndoneMoves(events).map((e) => e.seq);

describe('withoutUndoneMoves', () => {
  it('retire l’annulation et le passage qu’elle défait, dans l’ordre reçu', () => {
    expect(left([move(1), move(2), move(3, 'a', true)])).toEqual([1]);
    expect(left([move(3, 'a', true), move(2), move(1)])).toEqual([1]);
  });
  it('deux annulations de suite défont les deux derniers passages', () => {
    expect(left([move(1), move(2), move(3), move(4, 'a', true), move(5, 'a', true)])).toEqual([1]);
  });
  it('un passage refait après l’annulation compte', () => {
    expect(left([move(1), move(2), move(3, 'a', true), move(4)])).toEqual([1, 4]);
  });
  it('les autres cartes et les autres gestes restent', () => {
    const edit: MoveEvent = { seq: 3, entityId: 'a', action: 'updated', data: { undo: true } };
    expect(left([move(1), move(2, 'b'), edit, move(4, 'a', true)])).toEqual([2, 3]);
    expect(left([move(1), move(2, 'b')])).toEqual([1, 2]);
  });
  it('passages de plusieurs postes mêlés : l’annulation retire le passage qu’elle défait, pas le plus proche', () => {
    const step = (seq: number, before: string, after: string, undo = false): MoveEvent => ({ ...move(seq, 'a', undo), changes: [{ field: 'state', before, after }] });
    const mixed = [step(1, 'a_faire', 'en_cours'), step(2, 'a_faire', 'bloquee'), step(3, 'en_cours', 'a_faire', true)];
    expect(left(mixed)).toEqual([2]);
    // Changements encore en texte, comme la base les garde.
    expect(left(mixed.map((e) => ({ ...e, changes: JSON.stringify(e.changes) })))).toEqual([2]);
    // Aller, retour, aller, puis deux annulations : la première défait le dernier aller, la seconde le retour.
    expect(left([step(1, 'a', 'b'), step(2, 'b', 'a'), step(3, 'a', 'b'), step(4, 'b', 'a', true), step(5, 'a', 'b', true)])).toEqual([1]);
  });
  it('une annulation dont le passage n’a pas été lu est retirée seule', () => {
    expect(left([move(5, 'a', true), move(6)])).toEqual([6]);
  });
});

describe('dates réelles de fin', () => {
  it('terminée, rouverte, puis le geste annulé : la première fin reste la bonne', () => {
    const step = (seq: number, at: string, before: string, after: string, undo = false): ActualEndEvent => ({ seq, at, action: 'transitioned', entityKind: 'item', entityId: 'a', changes: [{ field: 'state', before, after }], data: undo ? { undo: true } : null });
    const events = [
      step(1, '2026-12-10T09:00:00.000Z', 'en_cours', 'terminee'),
      step(2, '2026-12-24T09:00:00.000Z', 'terminee', 'en_cours'),
      step(3, '2026-12-24T09:01:00.000Z', 'en_cours', 'terminee', true),
    ];
    const card = { id: 'a', typeKey: 'action', state: 'terminee' } as Item;
    expect(actualEnds(simpleMethod, [card], events).get('a')).toEqual({ kind: 'date', date: '2026-12-10' });
  });
});
