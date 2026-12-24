/** Relecture de la version 2, documents-16 : « d’Inès » dans « Pour vous », les temps à viser, l'équipe, les réunions et l'encart « Visas ». */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActivityLine } from '../../src/core/activity';
import type { DocReviewReviewer } from '../../src/core/contracts/api/docReviews';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import { ToastProvider } from '../../src/renderer/components/toast';
import { VisaPanelView } from '../../src/renderer/features/docreviews/VisaPanelView';
import { emptyVisaDraft } from '../../src/renderer/features/docreviews/visa-model';
import { Participants } from '../../src/renderer/features/meetings/Participants';
import { activityLineMeta } from '../../src/renderer/features/reminders/activity-model';
import { accessQuestion, defaultDeviceLabel } from '../../src/renderer/features/team/team-texts';
import { ReviewView } from '../../src/renderer/features/timesheets/ReviewView';

const INES = 'Inès Moreau';
const noop = () => undefined;

describe('documents-16 — « d’ » devant un nom, à l’écran', () => {
  it('« Pour vous » : visa inscrit ou changé pour une autre personne', () => {
    const line = (kind: 'visa_given' | 'visa_changed'): ActivityLine => ({ key: 'k', kind, projectId: 'p1', projectName: 'Alpha', itemId: 'doc-1', ref: 'N-1', title: 'Cahier', at: '2026-11-27T09:00:00.000Z', seq: 3, by: 'Marc', receivedFrom: INES, verdict: 'favorable' });
    expect(activityLineMeta(line('visa_given'), 'hier')).toBe('Marc a inscrit le visa reçu d’Inès Moreau : Favorable · Alpha · hier');
    expect(activityLineMeta(line('visa_changed'), 'hier')).toBe('Marc a changé le visa reçu d’Inès Moreau : Favorable · Alpha · hier');
  });

  it('temps à viser : nom des boutons', () => {
    const row = { personId: 'i', name: INES, start: '2026-11-01', end: '2026-11-30', quantity: 3, entries: 2 };
    const html = (state: 'to_review' | 'approved') =>
      renderToStaticMarkup(createElement(ReviewView, { ids: 'v', settings: { projectId: 'p', asOf: '2026-12-02', mode: 'visa', period: 'month', periods: [{ ...row, state }] }, unit: 'j', writable: true, busy: false, onSettings: noop, onApprove: noop, onUnapprove: noop, onRefuse: noop }));
    expect(html('to_review')).toContain('aria-label="Viser les temps d’Inès Moreau du 01/11/2026 au 30/11/2026"');
    expect(html('approved')).toContain('aria-label="Retirer le visa des temps d’Inès Moreau du 01/11/2026 au 30/11/2026"');
  });

  it('participants d’une réunion : champ de l’adresse et présence', () => {
    const detail = { meeting: { id: 'm1' }, editable: { content: true }, participants: [{ id: 'p1', name: INES, role: null, email: null, attendance: 'present' }] } as unknown as MeetingDetail;
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(Participants, { detail, ctx: { project: { id: 'p1' }, items: [], method: { definition: { objectTypes: [], workflows: [] } } } as never })));
    expect(html).toContain('Adresse d’Inès Moreau');
    expect(html).toContain('Présence d’Inès Moreau');
  });

  it('équipe : même règle pour le nom d’un ordinateur et la question du retrait', () => {
    expect(['Inès', 'Yasmine', 'Hugo'].map(defaultDeviceLabel)).toEqual(['Ordinateur d’Inès', 'Ordinateur de Yasmine', 'Ordinateur de Hugo']);
    expect(accessQuestion({ name: INES, me: false }, { kind: 'owner' }, { kind: 'none' })?.title).toBe('Retirer l’accès d’Inès Moreau ?');
  });

  it('formulaire du visa reçu : ni « de Inès », ni « que Inès »', () => {
    const reviewer = { id: 'r1', position: 0, accountId: null, name: INES, verdict: null, reason: null, inscribed: false, source: null, givenByName: null, givenAt: null, changeCause: null, canInscribe: true, canChange: false } satisfies DocReviewReviewer;
    const circuit = { id: 'c1', documentId: 'd1', version: 1, versionId: 'v1', dueOn: null, state: 'open' as const, openedByName: 'Paul', openedAt: '2026-12-01T09:00:00.000Z', endedByName: null, endedAt: null, rev: 1, reviewers: [reviewer] };
    const html = renderToStaticMarkup(
      createElement(VisaPanelView, { list: { documentId: 'd1', circuits: [circuit] }, versions: [{ id: 'v1', version: 1 }], currentVersion: 1, mode: { kind: 'visa', action: 'inscribe', reviewerId: 'r1', draft: emptyVisaDraft() }, busy: false, error: null, fieldError: null, notice: null, onMode: noop, onSubmit: noop }),
    );
    expect(html).toContain('visa-form');
    expect(html).not.toMatch(/\b(?:de|que) Inès/);
  });
});
