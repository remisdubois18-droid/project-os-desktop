/**
 * BAO-4 relance D-264, étape R-c (UC-18) — écran « Validation des temps » (rendu statique) et aides de la grille : réglage et états par
 * personne et période ; un bouton par geste possible selon l'état, aucun sur un projet qui ne se modifie plus ; phrases des jours
 * verrouillés et d'une période refusée.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TimesheetReviewSettings, TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import { lockMessage, reviewSettingText } from '../../src/core/timesheets';
import { lockedDays, refusalText, reviewStateLabel } from '../../src/renderer/features/timesheets/review';
import { ReviewView } from '../../src/renderer/features/timesheets/ReviewView';

const base: TimesheetReviewSettings = { projectId: 'p-1', asOf: '2026-12-02', mode: 'visa', period: 'month' };
const periods: NonNullable<TimesheetReviewSettings['periods']> = [
  { personId: 'c', name: 'Claire', start: '2026-11-01', end: '2026-11-30', state: 'to_review', quantity: 3, entries: 2 },
  { personId: 'h', name: 'Hugo', start: '2026-11-01', end: '2026-11-30', state: 'refused', quantity: 1, entries: 1, decidedAt: '2026-12-02T09:00:00.000Z', decidedBy: 'Paul', reason: 'Il manque le 19' },
  { personId: 'n', name: null, start: '2026-10-01', end: '2026-10-31', state: 'approved', quantity: 2, entries: 1, decidedAt: '2026-11-02T09:00:00.000Z', decidedBy: 'Paul' },
  { personId: 'c', name: 'Claire', start: '2026-12-01', end: '2026-12-31', state: 'open', quantity: 1, entries: 1 },
];
const noop = () => undefined;
const render = (settings: TimesheetReviewSettings, writable = true) =>
  renderToStaticMarkup(createElement(ReviewView, { ids: 'v', settings, unit: 'j', writable, busy: false, onSettings: noop, onApprove: noop, onUnapprove: noop, onRefuse: noop }));

describe('R-c : section « Validation des temps »', () => {
  it('le réglage en une phrase, puis son choix : deux modes, quatre périodes', () => {
    const html = render(base);
    expect(html).toContain(reviewSettingText('visa', 'month'));
    expect(reviewSettingText('visa', 'month')).toBe('Visa du chef de projet, période mensuelle');
    expect(reviewSettingText('none', 'week')).toBe('Pas de validation');
    expect(html).toContain('Pas de validation');
    expect(html).toContain('Visa du chef de projet');
    for (const p of ['hebdomadaire', 'mensuelle', 'trimestrielle', 'semestrielle']) expect(html).toContain(p);
  });

  it('mode visa : une ligne par personne et période, un geste par état — « Viser » et « Refuser » à viser, « Retirer le visa », « Retirer le refus » ; motif lu', () => {
    const html = render({ ...base, periods });
    expect(html).toContain('aria-label="Viser les temps de Claire du 01/11/2026 au 30/11/2026"');
    expect(html).toContain('aria-label="Refuser les temps de Claire du 01/11/2026 au 30/11/2026"');
    expect(html).toContain('aria-label="Retirer le refus des temps de Hugo du 01/11/2026 au 30/11/2026"');
    expect(html).toContain('aria-label="Retirer le visa des temps de personne retirée de la liste du 01/10/2026 au 31/10/2026"');
    expect(html).toContain('Il manque le 19');
    expect(html).toContain('visée le 02/11/2026 par Paul');
    // Période en cours : ni « Viser » ni « Refuser ».
    expect(html).not.toContain('aria-label="Viser les temps de Claire du 01/12/2026');
    expect(html).toContain('ouverte');
  });

  it('projet qui ne se modifie plus : états lus, aucun geste', () => {
    const html = render({ ...base, periods }, false);
    expect(html).not.toContain('aria-label="Viser');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('>Visa</th>');
    expect(html).toContain('Il manque le 19');
  });

  it('libellés des états', () => {
    expect(['open', 'to_review', 'approved', 'refused'].map((s) => reviewStateLabel(s as never))).toEqual(['ouverte', 'à viser', 'visée', 'refusée']);
  });
});

describe('R-c : grille de la personne', () => {
  const review: NonNullable<TimesheetWeek['review']> = {
    mode: 'visa',
    period: 'month',
    locks: [{ day: '2026-11-16', approvedAt: '2026-12-02T09:00:00.000Z', approvedBy: 'Paul' }],
    refusals: [{ start: '2026-10-01', end: '2026-10-31', reason: 'Il manque le 19', refusedAt: '2026-11-02T09:00:00.000Z' }],
  };
  it('jours verrouillés et leur phrase (« période visée le … par … : demandez le retrait du visa »)', () => {
    expect([...lockedDays(review).keys()]).toEqual(['2026-11-16']);
    expect(lockedDays(undefined).size).toBe(0);
    expect(lockMessage('2026-12-02T09:00:00.000Z', 'Paul')).toBe('Période visée le 02/12/2026 par Paul : demandez le retrait du visa.');
  });
  it('période refusée : le motif et ce qu’il faut faire', () => {
    expect(refusalText(review.refusals[0]!, null)).toBe('Vos temps du 01/10/2026 au 31/10/2026 ont été refusés : « Il manque le 19 ». Corrigez-les : la période repassera « à viser ».');
    expect(refusalText(review.refusals[0]!, 'Paul')).toBe('Les temps de Paul du 01/10/2026 au 31/10/2026 ont été refusés : « Il manque le 19 ». Corrigez-les : la période repassera « à viser ».');
  });
});
