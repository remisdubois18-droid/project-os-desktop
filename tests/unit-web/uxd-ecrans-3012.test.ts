/** Défauts des écrans relevés le 30/12/2026 (D-1285 à D-1294) : règles d'écran essayées seules. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { createTitle } from '../../src/renderer/components/create-words';
import { filterWord, ListFilters } from '../../src/renderer/components/ListFilters';
import { OtherActions } from '../../src/renderer/components/OtherActions';
import { lateToAcceptCount, type MyWork } from '../../src/renderer/features/my-work/data';
import { groupedCreateTypes } from '../../src/renderer/features/projects/create-menu';
import { HistoryEventsTable } from '../../src/renderer/features/projects/history-events-table';

describe('D-1291 — filtres d’une liste', () => {
  it('le bouton dit combien de filtres sont choisis ; les filtres restent dans la page, repliés seulement en petite fenêtre', () => {
    expect([filterWord(0), filterWord(2)]).toEqual(['Filtrer', 'Filtrer (2)']);
    const html = renderToStaticMarkup(h(ListFilters, { active: 1, children: h('select', { 'aria-label': 'Projet' }) }));
    expect(html).toContain('Filtrer (1)');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Projet"');
  });
});

describe('D-1292 — créer un élément', () => {
  it('le titre de la fenêtre vient du nom du type', () => expect(createTitle('Risque')).toBe('Ajouter : Risque'));
});

describe('D-1289 — « Autre élément… »', () => {
  it('ce que la rubrique montre vient en tête, dans son ordre ; le reste suit, séparé', () => {
    const types = ['action', 'risque', 'campagne', 'test'].map((key) => ({ key, traits: key === 'action' ? ['action'] : key === 'risque' ? ['risk'] : [] }));
    const menu = groupedCreateTypes(types, ['test', 'campagne']);
    expect(menu.map((m) => m.type.key)).toEqual(['test', 'campagne', 'action', 'risque']);
    expect(menu.map((m) => m.separatorBefore)).toEqual([false, false, true, true]);
  });
});

describe('D-1294 — Ma journée, « Autres gestes », historique', () => {
  const work = (decisions: object[], overdue: object[] = []): MyWork => ({ today: '2026-12-30', projects: [{ decisions, overdue }] }) as unknown as MyWork;

  it('compte à part les livrables en retard à valider, sans compter deux fois un élément déjà en retard', () => {
    const late = { id: 'a', accept: true, date: '2026-12-21' };
    expect(lateToAcceptCount(work([late, { id: 'b', accept: true, date: '2027-01-04' }, { id: 'c', date: '2026-12-01' }, { id: 'd', accept: true, date: null }]))).toBe(1);
    expect(lateToAcceptCount(work([late], [late]))).toBe(0);
    expect(lateToAcceptCount(undefined)).toBe(0);
  });

  it('« Autres gestes » dit ce qu’il contient, et garde son nom', () => {
    const html = renderToStaticMarkup(h(OtherActions, { what: 'Créer une extension', children: h('p', null, 'corps') }));
    expect(html).toContain('Autres gestes');
    expect(html).toContain('Créer une extension');
    expect(html).toMatch(/aria-describedby="([^"]+)-what"/);
  });

  it('l’historique n’écrit pas deux fois la même chose sur une ligne', () => {
    const method = { key: simpleMethod.key, version: simpleMethod.version, name: simpleMethod.name, definition: simpleMethod } as MethodVersionRecord;
    const ev = (id: string, action: string, changes: HistoryEvent['changes']): HistoryEvent => ({
      seq: 1, id, at: '2026-12-30T10:00:00Z', actorId: 'u', actorName: 'Lou', projectId: 'p', entityKind: 'item', entityId: id, action, changes, data: { ref: 'A-1', title: 'Un' }, correlationId: null,
    });
    const cells = (e: HistoryEvent) => [...renderToStaticMarkup(h(HistoryEventsTable, { events: [e], method, byId: new Map(), projectName: new Map(), projectId: 'p' })).matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1]!.split(/<[^>]+>/).join('').trim());
    const created = cells(ev('a', 'created', []));
    expect(created[3]).not.toBe('');
    expect(created[4]).toBe('');
    expect(cells(ev('b', 'updated', [{ field: 'title', before: 'Un', after: 'Deux' }]))[4]).toContain('Un → Deux');
  });
});
