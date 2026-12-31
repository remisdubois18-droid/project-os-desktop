/** Kanban et fiche de l'apparence « Frise » (D-514) : initiales, durée d'un blocage, motif, contenu d'une carte. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, Item } from '../../src/core/contracts/entities';
import { BUILTIN_METHODS, simpleMethod } from '../../src/core/methods/builtin';
import { initialsOf } from '../../src/renderer/components/Avatar';
import { LateWords, blockedWords } from '../../src/renderer/components/overdue';
import { blockedReason, ItemBlockedBox } from '../../src/renderer/features/projects/ItemSheetParts';
import { KanbanCard } from '../../src/renderer/features/projects/views/KanbanCard';
import { daysInState } from '../../src/renderer/features/projects/views/use-blocked-since';

const TODAY = '2026-12-23';
const passage = (seq: number, entityId: string, after: string, at: string, comment?: string, before: string | null = null) =>
  ({ seq, id: `e${seq}`, at, entityId, entityKind: 'item', action: 'transitioned', changes: [{ field: 'state', before, after }], data: comment ? { comment } : null }) as unknown as HistoryEvent;

describe('initiales', () => {
  it('première lettre du premier et du dernier mot, en capitales', () => {
    expect(['Camille Martin', 'élodie', 'Jean-Marc de La Tour', '  ', ''].map(initialsOf)).toEqual(['CM', 'É', 'JT', '', '']);
  });
});

describe('depuis quand une carte est bloquée', () => {
  const events = [passage(3, 'a', 'bloquee', '2026-12-11T10:00:00.000Z', 'Attend la direction.'), passage(1, 'a', 'bloquee', '2026-12-01T10:00:00.000Z', 'Ancien motif.'), passage(2, 'a', 'en_cours', '2026-12-05T10:00:00.000Z'), passage(4, 'b', 'en_cours', '2026-12-20T10:00:00.000Z')];
  it('compte les jours depuis le dernier passage dans le statut actuel, quel que soit l’ordre lu', () => {
    expect([...daysInState([{ id: 'a', state: 'bloquee' }], events, TODAY)]).toEqual([['a', 12]]);
  });
  it('ne dit rien quand le dernier passage connu mène ailleurs, ou qu’aucun n’est lu', () => {
    expect(daysInState([{ id: 'b', state: 'bloquee' }, { id: 'c', state: 'bloquee' }], events, TODAY).size).toBe(0);
  });
  it('reprend le motif du dernier passage, jamais un ancien', () => {
    expect(blockedReason({ id: 'a', state: 'bloquee' }, events, TODAY)).toEqual({ text: 'Attend la direction.', at: '2026-12-11T10:00:00.000Z', days: 12 });
    expect(blockedReason({ id: 'b', state: 'bloquee' }, events, TODAY)).toEqual({ text: null, at: null, days: null });
  });
  it('un déplacement annulé ne change ni le motif ni la durée (relevé kanban-2)', () => {
    const undone = [...events, passage(10, 'a', 'terminee', '2026-12-23T09:00:00.000Z', undefined, 'bloquee'), { ...passage(11, 'a', 'bloquee', '2026-12-23T09:00:05.000Z', undefined, 'terminee'), data: { comment: 'Déplacement annulé', undo: true } } as HistoryEvent];
    expect(blockedReason({ id: 'a', state: 'bloquee' }, undone, TODAY)).toEqual({ text: 'Attend la direction.', at: '2026-12-11T10:00:00.000Z', days: 12 });
    expect([...daysInState([{ id: 'a', state: 'bloquee' }], undone, TODAY)]).toEqual([['a', 12]]);
  });
  it('n’affirme « Aucun motif écrit » que si le passage a été lu sans motif', () => {
    const box = (id: string, lus?: HistoryEvent[]) => renderToStaticMarkup(createElement(ItemBlockedBox, { item: { id, state: 'bloquee' } as Item, events: lus }));
    expect(box('a')).not.toContain('Aucun motif');
    expect(box('b', events)).not.toContain('Aucun motif');
    expect(box('z', [passage(9, 'z', 'bloquee', '2026-12-20T10:00:00.000Z')])).toContain('Aucun motif écrit');
    expect(box('a', events)).toContain('Attend la direction.');
  });
});

describe('blocage et retard dans le Planning et le Calendrier', () => {
  it('le mot du blocage vient du statut de la méthode ; un élément terminé ou à faire n’en a pas', () => {
    const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.phases')!;
    const it1 = (id: string, state: string) => ({ id, ref: id, typeKey: 'action', title: id, state, fields: {} }) as unknown as Item;
    expect([...blockedWords(def, [it1('A-1', 'bloquee'), it1('A-2', 'terminee'), it1('A-3', 'a_faire')])]).toEqual([['A-1', 'Bloquée']]);
  });
  it('le nombre de jours se voit, « En retard » reste lu ; sans retard compté, « En retard » se voit', () => {
    expect(renderToStaticMarkup(createElement(LateWords, { due: '2026-12-10', today: '2026-12-23' }))).toBe('<span aria-hidden="true">13 jours de retard</span><span class="sr-only">En retard de 13 jours</span>');
    expect(renderToStaticMarkup(createElement(LateWords, {}))).toBe('<span>En retard</span>');
  });
});

describe('carte du Kanban', () => {
  const item = { id: 'i1', ref: 'A-2', title: 'Valider le plan', typeKey: 'action', state: 'bloquee', fields: { echeance: '2026-12-11', responsable: 'Camille Martin' }, deletedAt: null } as unknown as Item;
  const rendu = (props: Record<string, unknown>) =>
    renderToStaticMarkup(
      createElement(KanbanCard, {
        item, def: simpleMethod, stateLabels: {}, dragging: false, overdue: true, today: TODAY, dropSpot: undefined, readOnly: true, computedKeys: [], computed: undefined,
        onOpen: () => undefined, onDragStart: () => undefined, onDragEnd: () => undefined, onKeyDown: () => undefined, ...props,
      } as never),
    );
  it('bloquée : le bandeau passe devant, la date reste neutre et le retard est lu', () => {
    const h = rendu({ blocked: { label: 'Bloquée', days: 12 } });
    expect(h).toContain('Bloquée depuis 12 jours');
    expect(h).not.toContain('j de retard');
    expect(h).toContain('En retard');
    expect(h.indexOf('Bloquée depuis')).toBeLessThan(h.indexOf('Valider le plan'));
  });
  it('en retard : le nombre de jours pour l’œil, l’échéance entière lue', () => {
    const h = rendu({});
    expect(h).toContain('<span aria-hidden="true">12 j de retard</span>');
    expect(h).toContain('title="Échéance 11/12/2026, 12 jours de retard"');
  });
  it('lecture seule : les initiales, sans bouton pour changer la personne', () => {
    const h = rendu({ onAssign: undefined });
    expect(h).toContain('data-initials="CM"');
    expect(h).toContain('<span class="sr-only">Camille Martin</span>');
    expect(h).not.toContain('data-testid="kanban-card-person"');
  });
});
