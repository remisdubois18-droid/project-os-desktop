/**
 * Mandat D-288, tranche X-S (S32-a) — écran de la recherche globale, sans jsdom : groupe « Documents » (ajouté en fin), métadonnées
 * d'une ligne (titre du document, « Version n · état des visas », projet, extrait du texte), route d'un résultat (onglet
 * « Documents » du projet, demande de la version), demande prise une seule fois et pour le seul projet visé. Les autres familles
 * gardent leur forme de route. L'écran ne fait aucun appel pour savoir : il n'affiche que ce que la recherche rend.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../../src/core/contracts/api/search';
import { SearchResults } from '../../src/renderer/features/search/SearchResults';
import { KIND_LABEL, KIND_ORDER } from '../../src/renderer/features/search/search-messages';
import { groupedHits, requestOpening, routeOfHit } from '../../src/renderer/features/search/use-search';
import { takeRequestedMeeting } from '../../src/renderer/shell/menu/meeting-request';
import { requestDocument, takeRequestedDocument } from '../../src/renderer/shell/menu/document-request';
import dialogSource from '../../src/renderer/features/search/SearchDialog.tsx?raw';
import requestSource from '../../src/renderer/shell/menu/document-request.ts?raw';

const hit = (kind: SearchHit['kind'], id: string, more: Partial<SearchHit> = {}): SearchHit => ({
  kind,
  id,
  projectId: 'P',
  itemId: kind === 'project' ? null : `item-${id}`,
  projectName: 'Refonte paie',
  title: id,
  ref: '',
  typeLabel: '',
  state: null,
  snippet: '',
  snippetField: null,
  ...more,
});
const pv = hit('document', 'V1', {
  itemId: 'D1',
  title: 'PV de recette paie',
  ref: 'DOC-1',
  typeLabel: 'Version 1 · 1 visa sur 1',
  snippet: 'Le bordereau trimestriel des cotisations est transmis sans écart.',
  snippetField: 'content',
});

describe('X-S — groupe « Documents »', () => {
  it('libellé « Documents », famille rangée après les cases (puis les pièces jointes, D-322)', () => {
    expect(KIND_LABEL.document).toBe('Documents');
    expect(KIND_ORDER.slice(-2)).toEqual(['document', 'file']);
    // D-830 : fournisseurs, salles et déroulés après les réunions ; D-1074 : ce qui s’est dit suit les réunions.
    // D-1380 : une réservation suit les salles ; formulaires, rappels et modèles de projet viennent après les déroulés.
    expect(KIND_ORDER.slice(0, 14)).toEqual(['project', 'card', 'meeting', 'spoken', 'supplier', 'thing', 'booking', 'runsheet', 'form', 'survey', 'reminder', 'model', 'comment', 'case']);
    expect(groupedHits([pv, hit('card', 'k1'), hit('case', 'c1')]).map((h) => h.kind)).toEqual(['card', 'case', 'document']);
  });

  it('une ligne : titre du document, référence, « Version 1 · 1 visa sur 1 », projet, extrait du texte ; état écrit', () => {
    const html = renderToStaticMarkup(createElement(SearchResults, { hits: [pv], listId: 'l', activeIndex: 0, labelledBy: 'h', onActive() {}, onOpen() {}, onKeyDown() {} }));
    expect(html).toContain('id="l-g-document"');
    expect(html).toMatch(/<div id="l-g-document" class="search-group-head">Documents<\/div>/);
    expect(html).toContain('<strong>PV de recette paie</strong>');
    expect(html).toContain('DOC-1');
    expect(html).toContain('Version 1 · 1 visa sur 1 · Refonte paie');
    expect(html).toContain('Le bordereau trimestriel des cotisations est transmis sans écart.');
    expect(html).not.toMatch(/valid/i);
    const archived = renderToStaticMarkup(createElement(SearchResults, { hits: [{ ...pv, state: 'archived' }], listId: 'l', activeIndex: -1, labelledBy: 'h', onActive() {}, onOpen() {}, onKeyDown() {} }));
    expect(archived).toContain('Archivée');
  });
});

describe('X-S — ouverture d’un résultat', () => {
  it('route : onglet « Documents » du projet, avec la demande du document et de la version ; les autres familles gardent leur forme', () => {
    expect(routeOfHit(pv)).toEqual({ route: { kind: 'project', projectId: 'P', tab: 'tab:documents' }, meetingId: null, document: { documentId: 'D1', versionId: 'V1' } });
    for (const k of ['project', 'card', 'meeting', 'comment', 'case'] as const) expect('document' in routeOfHit(hit(k, 'x')), k).toBe(false);
    expect(routeOfHit(hit('meeting', 'm1'))).toEqual({ route: { kind: 'project', projectId: 'P', tab: 'tab:meetings' }, meetingId: 'item-m1' });
  });

  it('demande prise une seule fois, pour le seul projet visé ; une nouvelle demande remplace l’ancienne', () => {
    expect(takeRequestedDocument('P')).toBeNull();
    requestDocument('P', 'D1', 'V1');
    expect(takeRequestedDocument('Q')).toBeNull();
    expect(takeRequestedDocument('P')).toEqual({ documentId: 'D1', versionId: 'V1' });
    expect(takeRequestedDocument('P')).toBeNull();
    requestDocument('P', 'D1', 'V1');
    requestDocument('R', 'D2', 'V9');
    expect(takeRequestedDocument('P')).toBeNull();
    expect(takeRequestedDocument('R')).toEqual({ documentId: 'D2', versionId: 'V9' });
  });

  it('ouvrir un résultat (reprise, mutation MG) : un résultat « Documents » dépose la demande de sa version, une réunion la sienne, une carte aucune', () => {
    takeRequestedDocument('P');
    takeRequestedMeeting('P');
    expect(requestOpening(pv)).toEqual({ kind: 'project', projectId: 'P', tab: 'tab:documents' });
    expect(takeRequestedDocument('P')).toEqual({ documentId: 'D1', versionId: 'V1' });
    expect(takeRequestedMeeting('P')).toBeNull();
    expect(requestOpening(hit('meeting', 'm1'))).toEqual({ kind: 'project', projectId: 'P', tab: 'tab:meetings' });
    expect(takeRequestedMeeting('P')).toBe('item-m1');
    expect(takeRequestedDocument('P')).toBeNull();
    expect(requestOpening(hit('card', 'k1'))).toEqual({ kind: 'project', projectId: 'P', itemId: 'item-k1' });
    expect(takeRequestedDocument('P')).toBeNull();
    expect(takeRequestedMeeting('P')).toBeNull();
  });

  it('l’écran ouvre par `requestOpening` (une seule implémentation) ; aucun appel, aucun stockage du navigateur', () => {
    expect(dialogSource).toContain('const route = requestOpening(hit);');
    expect(dialogSource).not.toMatch(/requestDocument\(|requestMeeting\(/);
    const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code(requestSource)).not.toMatch(/localStorage|sessionStorage|indexedDB|\bcall\(|callIfAllowed/);
  });
});
