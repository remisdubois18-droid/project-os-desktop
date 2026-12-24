/**
 * Relecture de la version 2, documents-18 et documents-21 à l'écran : l'encart « Visas » en lecture seule ne montre aucun bouton et dit
 * pourquoi ; l'étiquette de la liste ne parle de retard que s'il se rattrape, et dit les avis défavorables.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DocReviewCircuit, DocReviewList, DocReviewPending, DocReviewReviewer } from '../../src/core/contracts/api/docReviews';
import { VisaPanelView } from '../../src/renderer/features/docreviews/VisaPanelView';
import { visasLabel } from '../../src/renderer/features/documents/DocumentsTab';

const REASON = 'Ce projet n’est plus actif : ses visas sont en lecture seule.';
const reviewer = { id: 'r1', position: 0, accountId: null, name: 'Inès Moreau', verdict: null, reason: null, inscribed: false, source: null, givenByName: null, givenAt: null, changeCause: null, canInscribe: true, canChange: false } satisfies DocReviewReviewer;
const circuit = { id: 'c1', documentId: 'd1', version: 1, versionId: 'v1', dueOn: '2026-12-21', state: 'open', openedByName: 'Paul', openedAt: '2026-12-01T09:00:00.000Z', endedByName: null, endedAt: null, rev: 1, reviewers: [reviewer] } satisfies DocReviewCircuit;
const html = (list: DocReviewList) =>
  renderToStaticMarkup(createElement(VisaPanelView, { list, versions: [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }], currentVersion: 2, mode: { kind: 'idle' }, busy: false, error: null, fieldError: null, notice: null, onMode: () => undefined, onSubmit: () => undefined }));

describe('documents-18 — encart « Visas » en lecture seule', () => {
  it('gestes offerts dans un projet actif', () => {
    const h = html({ documentId: 'd1', circuits: [circuit] });
    for (const id of ['visa-inscribe-r1', 'visa-close', 'visa-withdraw', 'visa-renew']) expect(h).toContain(id);
    expect(h).not.toContain('visa-read-only');
  });
  it('aucun bouton, raison dite, circuit toujours lisible', () => {
    for (const circuits of [[circuit], []]) {
      const h = html({ documentId: 'd1', circuits, readOnly: REASON });
      expect(h).not.toContain('<button');
      expect(h).toContain(REASON);
    }
    expect(html({ documentId: 'd1', circuits: [circuit], readOnly: REASON })).toContain('Inès Moreau : visa attendu');
  });
});

describe('étiquette « Visas » de la liste des documents', () => {
  const TODAY = '2026-12-24';
  const pending = (o: Partial<DocReviewPending> = {}): DocReviewPending => ({ documentId: 'd1', circuitId: 'c1', version: 1, given: 0, total: 1, reserves: 0, unfavorable: 0, waiting: ['Inès Moreau'], dueOn: '2026-12-21', ...o });
  const active = { status: 'active' } as const;

  it('projet actif : retard en jaune, date à venir neutre', () => {
    expect(visasLabel(pending(), active, false, TODAY)).toEqual({ text: 'Visas : 0 sur 1, en retard (21/12/2026)', alert: true });
    expect(visasLabel(pending({ dueOn: '2026-12-24' }), active, false, TODAY)).toEqual({ text: 'Visas : 0 sur 1, pour le 24/12/2026', alert: false });
    expect(visasLabel(pending({ dueOn: null }), active, false, TODAY)).toEqual({ text: 'Visas : 0 sur 1', alert: false });
  });

  it('documents-18 : projet clos, archivé, rendu, ou document archivé : le compte reste, sans retard', () => {
    const quiet = { text: 'Visas : 0 sur 1', alert: false };
    expect(visasLabel(pending(), { status: 'closed' }, false, TODAY)).toEqual(quiet);
    expect(visasLabel(pending(), { status: 'archived' }, false, TODAY)).toEqual(quiet);
    expect(visasLabel(pending(), { ...active, handedBack: { to: 'Paul', at: '2026-11-04T10:00:00.000Z' } }, false, TODAY)).toEqual(quiet);
    expect(visasLabel(pending(), active, true, TODAY)).toEqual(quiet);
  });

  it('documents-18 : une personne en Lecture dans un projet partagé voit encore le retard', () => {
    const teamRights = { owner: false, rights: {} } as never;
    expect(visasLabel(pending(), { ...active, teamRights } as never, false, TODAY).alert).toBe(true);
  });

  it('documents-21 : avis défavorable en couleur d’alerte, réserve dite', () => {
    expect(visasLabel(pending({ given: 1, total: 3, unfavorable: 1, dueOn: null }), active, false, TODAY)).toEqual({ text: 'Visas : 1 sur 3, 1 défavorable', alert: true });
    expect(visasLabel(pending({ given: 2, total: 5, reserves: 2, dueOn: null }), active, false, TODAY)).toEqual({ text: 'Visas : 2 sur 5, 2 réserves', alert: false });
    expect(visasLabel(pending({ given: 2, total: 3, reserves: 1, unfavorable: 1 }), active, false, TODAY).text).toBe('Visas : 2 sur 3, 1 réserve, 1 défavorable, en retard (21/12/2026)');
  });
});
