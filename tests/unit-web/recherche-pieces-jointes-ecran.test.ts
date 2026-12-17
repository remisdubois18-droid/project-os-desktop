/**
 * D-322 (audit FUN-09) : famille « Pièces jointes » de la recherche globale à l'écran — libellé, ligne (nom du fichier, « sur la
 * carte « … » », extrait), ouverture de la carte ou de la réunion qui porte la pièce.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../../src/core/contracts/api/search';
import { SearchResults } from '../../src/renderer/features/search/SearchResults';
import { KIND_LABEL } from '../../src/renderer/features/search/search-messages';
import { routeOfHit } from '../../src/renderer/features/search/use-search';

const P = '00000000-0000-7000-8000-000000000001';
const C = '00000000-0000-7000-8000-000000000002';
const F = '00000000-0000-7000-8000-000000000003';
const hit = (parent: 'card' | 'meeting'): SearchHit => ({
  kind: 'file', id: F, projectId: P, itemId: C, projectName: 'Chantier', title: 'pv-reception.pdf', ref: 'A-1',
  typeLabel: parent === 'card' ? 'sur l’élément « Réception »' : 'sur la réunion « Comité »', state: null,
  snippet: 'Réserve : fissure sur la façade nord.', snippetField: 'content', parent,
});

describe('D-322 — pièces jointes dans la recherche', () => {
  it('libellé de la famille et ligne : nom du fichier, élément porteur, projet, extrait', () => {
    expect(KIND_LABEL.file).toBe('Pièces jointes');
    const html = renderToStaticMarkup(createElement(SearchResults, { hits: [hit('card')], listId: 'l', activeIndex: 0, labelledBy: 'h', onActive() {}, onOpen() {}, onKeyDown() {} }));
    expect(html).toContain('Pièces jointes');
    expect(html).toContain('pv-reception.pdf');
    expect(html).toContain('sur l’élément « Réception » · Chantier');
    expect(html).toContain('fissure sur la façade nord');
  });
  it('ouverture : la fiche de la carte, ou la réunion dans l’onglet Réunions', () => {
    expect(routeOfHit(hit('card'))).toEqual({ route: { kind: 'project', projectId: P, itemId: C }, meetingId: null });
    expect(routeOfHit(hit('meeting'))).toEqual({ route: { kind: 'project', projectId: P, tab: 'tab:meetings' }, meetingId: C });
  });
});
