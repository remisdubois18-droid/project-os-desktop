/** D-600 : ce qu'une ligne de résultat montre (blocage puis retard, projet clôturé ou archivé) et ce que les recherches prêtes envoient. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SearchHit } from '../../src/core/contracts/api/search';
import { READY_SEARCHES, type SearchToRun } from '../../src/renderer/features/search/SavedSearches';
import { SearchResults } from '../../src/renderer/features/search/SearchResults';
import { SearchController, type SearchDeps } from '../../src/renderer/features/search/use-search';

const facts: NonNullable<SearchHit['facts']> = { stateLabel: 'Bloquée', open: true, done: false, blocked: false, late: false, assignee: null, due: '2020-01-02' };
const row = (more: Partial<SearchHit>): string => {
  const hit: SearchHit = { kind: 'card', id: 'a', projectId: 'P', itemId: 'a', projectName: 'Refonte', title: 'Relire le devis', ref: 'A-1', typeLabel: 'Action', state: null, snippet: '', snippetField: null, ...more };
  return renderToStaticMarkup(createElement(SearchResults, { hits: [hit], listId: 'l', activeIndex: -1, labelledBy: 'h', onActive() {}, onOpen() {}, onKeyDown() {} }));
};

describe('D-600 — ligne de résultat', () => {
  it('bloqué et en retard : les deux sont écrits, le blocage d’abord, sans répéter le statut', () => {
    const both = row({ facts: { ...facts, blocked: true, late: true } });
    expect(both).toContain('data-blocked="true"');
    expect(both).toContain('data-overdue="true"');
    expect(both.indexOf('data-blocked')).toBeLessThan(both.indexOf('data-overdue'));
    expect(both.split('Bloquée')).toHaveLength(2);
  });

  it('un seul des deux, ou aucun : le statut seul revient quand rien ne presse', () => {
    expect(row({ facts: { ...facts, blocked: true } })).not.toContain('data-overdue');
    const late = row({ facts: { ...facts, stateLabel: 'En cours', late: true } });
    expect(late).toContain('En retard');
    expect(late).not.toMatch(/data-blocked|En cours/);
    expect(row({ facts: { ...facts, stateLabel: 'En cours' } })).toContain('<span>En cours</span>');
  });

  it('projet clôturé ou archivé : écrit sur la ligne, à côté de l’état de l’élément ; rien pour un projet actif', () => {
    expect(row({ projectState: 'closed' })).toContain('Projet clôturé');
    expect(row({ projectState: 'archived', state: 'archived' })).toMatch(/Archivée.*Projet archivé/);
    expect(row({ kind: 'project', projectState: 'closed' })).toContain('Projet clôturé');
    expect(row({})).not.toMatch(/Projet (clôturé|archivé)/);
  });
});

describe('D-600 — recherches prêtes et enregistrées', () => {
  const sent = (s: SearchToRun) => {
    const search = vi.fn<SearchDeps['search']>(async () => ({ hits: [], total: 0, more: false, capped: false }));
    const names = (who: 'me' | { name: string }) => [who === 'me' ? 'Camille Martin' : who.name];
    new SearchController({ search, setTimer: () => 0, clearTimer: () => undefined }, () => undefined, names).apply(s);
    return search.mock.calls[0]![0];
  };

  it('une recherche prête demande un statut, sans archives ni projet choisi : seuls les projets actifs sont lus', () => {
    for (const s of READY_SEARCHES) {
      const params = sent(s);
      expect(params.criteria?.status, s.name).toBeDefined();
      expect(params.includeArchived, s.name).toBe(false);
      expect(params.projectId, s.name).toBeUndefined();
    }
  });

  it('une recherche enregistrée rend sa case et son projet choisis', () => {
    expect(sent({ query: '', status: 'late', includeArchived: true, projectId: 'P', sort: 'due' })).toMatchObject({ includeArchived: true, projectId: 'P', criteria: { status: 'late' } });
  });
});
