/** T11a — socle d'événements : liste fermée, marque d'origine, règle d'or (aucune boucle), forme hostile refusée. */
import { describe, expect, it } from 'vitest';
import { CARD_EVENTS, EVENT_ORIGINS, parseCardEvent, triggersAutomation } from '../../src/core/domain/automation-events';

const P = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const I = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c';

describe('T11a — événements du Kanban', () => {
  it('la liste est fermée : sept événements', () => {
    expect([...CARD_EVENTS]).toEqual(['card.created', 'card.moved', 'card.done', 'card.undone', 'card.archived', 'card.dueChanged', 'card.labelAdded']);
  });
  it('table de vérité : seul un geste de la personne déclenche', () => {
    for (const kind of CARD_EVENTS) for (const origin of EVENT_ORIGINS) expect(triggersAutomation({ origin }), `${kind}/${origin}`).toBe(origin === 'person');
  });
  it('un événement bien formé est lu, tel quel', () => {
    expect(parseCardEvent({ kind: 'card.done', origin: 'person', projectId: P, itemId: I })).toEqual({ kind: 'card.done', origin: 'person', projectId: P, itemId: I });
  });
  it.each([
    ['clé en trop', { kind: 'card.done', origin: 'person', projectId: P, itemId: I, x: 1 }],
    ['genre inconnu', { kind: 'card.deleted', origin: 'person', projectId: P, itemId: I }],
    ['origine inconnue', { kind: 'card.done', origin: 'robot', projectId: P, itemId: I }],
    ['identifiant hostile', { kind: 'card.done', origin: 'person', projectId: '../x', itemId: I }],
    ['clé manquante', { kind: 'card.done', origin: 'person', projectId: P }],
    ['tableau', []],
    ['nul', null],
  ])('forme refusée : %s', (_n, v) => expect(parseCardEvent(v)).toBeNull());
});
