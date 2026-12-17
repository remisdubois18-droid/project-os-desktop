/**
 * BAO-4 relance D-264, étape R-c (UC-18) — écran « Validation des temps » (rendu statique) et aides de la grille : le réglage se lit par
 * tout lecteur, il ne se change et les états ne se lisent qu'avec le droit (`canManage`, `canReview`) ; un bouton par geste permis
 * selon l'état ; le motif d'un refus ne s'affiche qu'au viseur ; phrases des jours verrouillés et d'une période refusée.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TimesheetReviewSettings, TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import { lockMessage, reviewSettingText } from '../../src/core/timesheets';
import { lockedDays, refusalText, reviewStateLabel } from '../../src/renderer/features/timesheets/review';
import { ReviewView } from '../../src/renderer/features/timesheets/ReviewView';

const NONE = { settings: false, approve: false, refuse: false, unapprove: false };
const ALL = { settings: true, approve: true, refuse: true, unapprove: true };
const base: TimesheetReviewSettings = { projectId: 'p-1', asOf: '2026-12-02', mode: 'visa', period: 'month', canManage: false, canReview: false, gestures: NONE };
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
  it('tout lecteur : le réglage en une phrase, ni choix, ni états, ni bouton', () => {
    const html = render(base);
    expect(html).toContain(reviewSettingText('visa', 'month'));
    expect(reviewSettingText('visa', 'month')).toBe('Visa du chef de projet, période mensuelle');
    expect(reviewSettingText('none', 'week')).toBe('Pas de validation');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('Viser');
    expect(html).not.toContain('Claire');
  });

  it('responsable (droit de saisir pour les autres) : il change le réglage — deux choix, quatre périodes', () => {
    const html = render({ ...base, canManage: true, gestures: { ...NONE, settings: true } });
    expect(html).toContain('Pas de validation');
    expect(html).toContain('Visa du chef de projet');
    for (const p of ['hebdomadaire', 'mensuelle', 'trimestrielle', 'semestrielle']) expect(html).toContain(p);
  });

  it('viseur : une ligne par personne et période, un geste par état — « Viser » et « Refuser » à viser, « Retirer le visa », « Retirer le refus » ; motif lu', () => {
    const html = render({ ...base, canManage: true, canReview: true, gestures: ALL, periods });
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
    const html = render({ ...base, canManage: true, canReview: true, gestures: ALL, periods }, false);
    expect(html).not.toContain('aria-label="Viser');
    expect(html).not.toContain('<select');
    expect(html).toContain('Il manque le 19');
  });

  it('relance 8 (m4) : seulement les gestes permis — « Saisir pour une autre personne » sans le droit de régler : aucun formulaire', () => {
    const html = render({ ...base, canManage: true });
    expect(html).not.toContain('<select');
    expect(html).not.toContain('Enregistrer le réglage');
    expect(html).toContain(reviewSettingText('visa', 'month'));
  });

  it('relance 8 (m4) : viseur sans « refuser » ni « retirer » : « Viser » seul ; sans « viser » : aucun « Viser »', () => {
    const viser = render({ ...base, canManage: true, canReview: true, gestures: { ...NONE, approve: true }, periods });
    expect(viser).toContain('aria-label="Viser les temps de Claire du 01/11/2026 au 30/11/2026"');
    expect(viser).not.toContain('Refuser');
    expect(viser).not.toContain('Retirer');
    const sansViser = render({ ...base, canManage: true, canReview: true, gestures: { ...ALL, approve: false }, periods });
    expect(sansViser).not.toContain('aria-label="Viser');
    expect(sansViser).toContain('aria-label="Refuser les temps de Claire');
    expect(sansViser).toContain('aria-label="Retirer le refus des temps de Hugo');
    const sansRetirer = render({ ...base, canManage: true, canReview: true, gestures: { ...ALL, unapprove: false }, periods });
    expect(sansRetirer).not.toContain('Retirer');
    expect(sansRetirer).toContain('aria-label="Refuser les temps de Claire');
    // Aucun geste permis : pas de colonne « Gestes ».
    expect(render({ ...base, canManage: true, canReview: true, gestures: NONE, periods })).not.toContain('>Visa</th>');
  });

  it('relance 8 (m3) : en équipe, ses propres temps — aucun geste, et la phrase', () => {
    const own = [{ ...periods[0]!, own: true as const }, periods[1]!];
    const html = render({ ...base, canManage: true, canReview: true, gestures: ALL, periods: own });
    expect(html).not.toContain('aria-label="Viser les temps de Claire');
    expect(html).not.toContain('aria-label="Refuser les temps de Claire');
    expect(html).toContain('Vos propres temps sont visés par un autre responsable du projet.');
    expect(html).toContain('aria-label="Retirer le refus des temps de Hugo');
  });

  it('relance 9 (C1) : un visa posé par le compte de la personne sur ses propres temps — « à viser », la phrase, aucune trace « visée par » ; le viseur garde « Viser »', () => {
    const phrase = 'Un visa ou un refus posé par le compte de cette personne sur ses propres temps ne compte pas en équipe : la période reste à viser.';
    const html = render({ ...base, canManage: true, canReview: true, gestures: ALL, periods: [{ ...periods[0]!, voided: true as const }, periods[1]!] });
    expect(html).toContain(phrase);
    expect(html.split(phrase).length).toBe(2);
    expect(html).toContain('aria-label="Viser les temps de Claire du 01/11/2026 au 30/11/2026"');
    // Sans la marque : aucune phrase ; sur ses propres temps : la phrase, et toujours aucun geste.
    expect(render({ ...base, canManage: true, canReview: true, gestures: ALL, periods })).not.toContain('ne compte pas en équipe');
    const own = render({ ...base, canManage: true, canReview: true, gestures: ALL, periods: [{ ...periods[0]!, own: true as const, voided: true as const }] });
    expect(own).toContain(phrase);
    expect(own).toContain('Vos propres temps sont visés par un autre responsable du projet.');
    expect(own).not.toContain('aria-label="Viser');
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
    expect(refusalText(review.refusals[0]!)).toBe('Vos temps du 01/10/2026 au 31/10/2026 ont été refusés : « Il manque le 19 ». Corrigez-les : la période repassera « à viser ».');
  });
});
