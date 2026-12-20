/**
 * Mandat D-288, tranche s21-options (S21 ; UC-15, UC-16) — règle pure `compareOptions` : deux options d'une demande urgente comparées côte à côte,
 * sans rien écrire. Chaque option réemploie les calculs de l'aperçu d'une option seule (`planChangeReport`, `budgetReportAmount`, `envelopeRaiseOf`,
 * `savingAmount`) comme si elle était approuvée : mêmes chiffres (essai croisé). Rôle qui approuve : reçu de l'écran (matrice RACI, règle existante).
 *
 * Valeurs comptées à la main, jours de l'équipe du lundi au vendredi, aucun jour férié (octobre-novembre 2031 : 13 lu, 17 ve, 20 lu, 27 lu,
 * 31 ve).
 */
import { describe, expect, it } from 'vitest';
import { budgetReportAmount, envelopeRaiseOf } from '../../src/core/changes/report-budget';
import { compareOptions, planChangeReport, type CompareInput, type OptionInput } from '../../src/core/changes/report-plan';
import type { ImpactValue } from '../../src/core/changes/impacts';
import type { ShiftLink, ShiftTask } from '../../src/core/domain/successor-shift';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const CAL = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] });
const v = (value: number): ImpactValue => ({ kind: 'value', value });
const EMPTY: ImpactValue = { kind: 'empty' };
const UNSET: ImpactValue = { kind: 'unset' };

const TASKS: ShiftTask[] = [
  { id: 'recette', start: '2031-10-13', end: '2031-10-17', milestone: false, category: 'todo', calendar: null },
  { id: 'mes', start: '2031-10-20', end: '2031-10-20', milestone: true, category: 'todo', calendar: null },
  { id: 'vieux', start: '2031-12-01', end: '2031-12-05', milestone: false, category: 'cancelled', calendar: null },
];
const LINKS: ShiftLink[] = [{ pred: 'recette', succ: 'mes' }];

const option = (over: Partial<OptionInput> & { id: string }): OptionInput => ({
  ref: over.id.toUpperCase(),
  title: `Option ${over.id}`,
  status: 'pending',
  delay: v(0),
  cost: v(0),
  affected: [],
  approver: { kind: 'named', names: ['Marie Martin'] },
  ...over,
});

const A = option({ id: 'c1', title: 'Décaler la recette de deux semaines', delay: v(10), cost: v(0), affected: ['recette'] });
const B = option({ id: 'c2', title: 'Renfort externe', delay: v(0), cost: v(8000) });

const input = (a: OptionInput, b: OptionInput, over: Partial<CompareInput> = {}): CompareInput => ({
  options: [a, b],
  tasks: TASKS,
  links: LINKS,
  calendar: CAL,
  projectItemIds: new Set(TASKS.map((t) => t.id)),
  budget: { lineTypes: 1, envelopeField: 'enveloppe', envelopeValue: 50000, canRaise: true },
  ...over,
});

describe('deux options : planning et budget côte à côte', () => {
  it('A décale la recette de 10 jours de travail (jalon repoussé de 9, fin du projet de 9) ; B coûte 8 000 € (ligne nouvelle, enveloppe relevée)', () => {
    const c = compareOptions(input(A, B));
    const [a, b] = c.options;
    expect(a.plan.status === 'ok' && a.plan.steps.map((s) => [s.id, s.days, s.start, s.end, s.direct])).toEqual([
      ['recette', 10, '2031-10-27', '2031-10-31', true],
      // Un jalon successeur peut tomber le jour même de la fin de son prédécesseur (règle de GANTT-LIENS) : 9 jours de travail.
      ['mes', 9, '2031-10-31', '2031-10-31', false],
    ]);
    expect(a.milestones.map((m) => [m.id, m.end])).toEqual([['mes', '2031-10-31']]);
    // Fin du projet : la plus tardive des fins des éléments non annulés (l'élément annulé du 5 décembre ne compte pas).
    expect(a.end).toEqual({ before: '2031-10-20', after: '2031-10-31', days: 9 });
    expect(a.budget).toEqual({ kind: 'none', status: 'zero' });
    expect(a.missing).toEqual([]);

    expect(b.plan).toEqual({ status: 'zero' });
    expect(b.milestones).toEqual([]);
    expect(b.end).toEqual({ before: '2031-10-20', after: '2031-10-20', days: 0 });
    expect(b.budget).toEqual({ kind: 'raise', amount: 8000, lineTypes: 1, envelope: { kind: 'raise', field: 'enveloppe', before: 50000, after: 58000 } });
    expect(b.missing).toEqual([]);
    expect(c.decision).toEqual({ kind: 'open' });
  });

  it('essai croisé : mêmes chiffres que l’aperçu d’une option seule une fois approuvée (planning et budget)', () => {
    const c = compareOptions(input(A, B));
    const base = { tasks: TASKS, links: LINKS, calendar: CAL, projectItemIds: new Set(TASKS.map((t) => t.id)) };
    expect(c.options[0].plan).toEqual(planChangeReport({ ...base, approved: true, delay: A.delay, affected: A.affected }));
    expect(c.options[1].plan).toEqual(planChangeReport({ ...base, approved: true, delay: B.delay, affected: B.affected }));
    const amount = budgetReportAmount(true, B.cost);
    expect(amount).toEqual({ ok: true, amount: 8000 });
    const b = c.options[1].budget;
    expect(b.kind === 'raise' && [b.amount, b.envelope]).toEqual([8000, envelopeRaiseOf('enveloppe', 50000, 8000, true)]);
  });

  it('enveloppe : cas prudents de l’aperçu seul (vide, sans champ, sans droit) repris tels quels', () => {
    const empty = compareOptions(input(A, B, { budget: { lineTypes: 1, envelopeField: 'enveloppe', envelopeValue: undefined, canRaise: true } })).options[1].budget;
    expect(empty.kind === 'raise' && empty.envelope).toEqual({ kind: 'empty' });
    const noRight = compareOptions(input(A, B, { budget: { lineTypes: 1, envelopeField: 'enveloppe', envelopeValue: 50000, canRaise: false } })).options[1].budget;
    expect(noRight.kind === 'raise' && noRight.envelope).toEqual({ kind: 'no_right' });
    const noField = compareOptions(input(A, B, { budget: { lineTypes: 1, envelopeField: null, envelopeValue: undefined, canRaise: true } })).options[1].budget;
    expect(noField.kind === 'raise' && noField.envelope).toEqual({ kind: 'no_field' });
  });

  it('économie (impact négatif) : montrée en valeur positive, jamais une ligne ; gain de délai : rien n’est avancé', () => {
    const c = compareOptions(input(option({ id: 'c3', delay: v(-2), cost: v(-500), affected: ['recette'] }), B));
    expect(c.options[0].budget).toEqual({ kind: 'saving', amount: 500 });
    expect(c.options[0].plan).toEqual({ status: 'negative' });
    expect(c.options[0].end).toEqual({ before: '2031-10-20', after: '2031-10-20', days: 0 });
  });
});

describe('option sans effet', () => {
  it('impacts nuls : aucun élément repoussé, fin inchangée, aucun montant, rien ne manque', () => {
    const c = compareOptions(input(option({ id: 'c4' }), B));
    const o = c.options[0];
    expect(o.plan).toEqual({ status: 'zero' });
    expect(o.milestones).toEqual([]);
    expect(o.end.days).toBe(0);
    expect(o.budget).toEqual({ kind: 'none', status: 'zero' });
    expect(o.missing).toEqual([]);
  });
});

describe('données manquantes dites', () => {
  it('impact non chiffré, non réglé, sans élément concerné, sans « A » : chaque manque nommé', () => {
    const o = compareOptions(input(option({ id: 'c5', delay: EMPTY, cost: UNSET, approver: { kind: 'none' } }), B)).options[0];
    expect(o.missing).toEqual(['delay_unrated', 'cost_unset', 'approver']);
    expect(o.end).toEqual({ before: '2031-10-20', after: null, days: null });
    const p = compareOptions(input(option({ id: 'c6', delay: v(3), cost: EMPTY, approver: { kind: 'not_covered' } }), B)).options[0];
    expect(p.missing).toEqual(['no_affected', 'cost_unrated', 'approver']);
    const q = compareOptions(input(option({ id: 'c7', delay: UNSET, cost: v(500), approver: { kind: 'unread' } }), B, { budget: { lineTypes: 0, envelopeField: null, envelopeValue: undefined, canRaise: false } })).options[0];
    expect(q.missing).toEqual(['delay_unset', 'no_line_type', 'approver_unread']);
    // Budget qui ne suit pas le prévu : comme l'aperçu seul (`budgetPreviewOf` rend `null`), l'enveloppe ne bouge pas.
    expect(q.budget).toEqual({ kind: 'raise', amount: 500, lineTypes: 0, envelope: { kind: 'nothing' } });
    const r = compareOptions(input(option({ id: 'c8', delay: v(1.5), affected: ['recette'] }), B)).options[0];
    expect(r.missing).toEqual(['delay_not_integer']);
  });

  it('dépendances en boucle : planning non calculé, dit dans ce qui manque', () => {
    const loop: ShiftLink[] = [...LINKS, { pred: 'mes', succ: 'recette' }];
    const o = compareOptions(input(A, B, { links: loop })).options[0];
    expect(o.plan.status).toBe('cycle');
    expect(o.missing).toEqual(['plan_refused']);
  });

  it('élément repoussé sur un jour travaillé de sa personne seule : la fin change même à 0 jour de l’équipe', () => {
    const samedi = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6], holidays: () => [] });
    const tasks: ShiftTask[] = [{ id: 'recette', start: '2031-10-17', end: '2031-10-17', milestone: false, category: 'todo', calendar: samedi }];
    const o = compareOptions(input(option({ id: 'c9', delay: v(1), affected: ['recette'] }), B, { tasks, links: [], projectItemIds: new Set(['recette']) })).options[0];
    expect(o.end).toEqual({ before: '2031-10-17', after: '2031-10-18', days: 0 });
  });

  it('jours de l’équipe non lus : le planning ne se calcule pas et c’est dit', () => {
    const o = compareOptions(input(A, B, { calendar: null })).options[0];
    expect(o.plan).toEqual({ status: 'no_calendar' });
    expect(o.missing).toEqual(['no_calendar']);
    expect(o.end).toEqual({ before: '2031-10-20', after: null, days: null });
  });

  it('aucun élément daté : fin du projet inconnue', () => {
    const o = compareOptions(input(B, A, { tasks: [] })).options[0];
    expect(o.end).toEqual({ before: null, after: null, days: null });
  });
});

describe('décision : lue de la décision existante (statut de la demande), jamais faite ici', () => {
  const both = (sa: OptionInput['status'], sb: OptionInput['status']) => compareOptions(input({ ...A, status: sa }, { ...B, status: sb }));
  it('les deux en attente : à décider', () => {
    const c = both('pending', 'pending');
    expect(c.decision).toEqual({ kind: 'open' });
    expect(c.options.map((o) => o.decision)).toEqual(['open', 'open']);
  });
  it('A approuvée, B rejetée : A retenue, B tracée non retenue', () => {
    const c = both('approved', 'excluded');
    expect(c.decision).toEqual({ kind: 'retained', retained: 'c1', other: 'c2', otherTraced: true });
    expect(c.options.map((o) => o.decision)).toEqual(['retained', 'not_retained']);
  });
  it('A approuvée, B encore en attente : A retenue ; B jamais dite « non retenue » (la paire n’est pas gardée), seulement « l’autre est approuvée »', () => {
    const c = both('approved', 'pending');
    expect(c.decision).toEqual({ kind: 'retained', retained: 'c1', other: 'c2', otherTraced: false });
    expect(c.options.map((o) => o.decision)).toEqual(['retained', 'other_approved']);
  });
  it('B approuvée, A encore en attente : B retenue, A « l’autre est approuvée »', () => {
    const c = both('pending', 'approved');
    expect(c.decision).toEqual({ kind: 'retained', retained: 'c2', other: 'c1', otherTraced: false });
    expect(c.options.map((o) => o.decision)).toEqual(['other_approved', 'retained']);
  });
  it('les deux approuvées : dit, rien n’est choisi à la place de la personne ; les deux rejetées : aucune retenue', () => {
    expect(both('approved', 'approved').decision).toEqual({ kind: 'both' });
    expect(both('excluded', 'excluded').decision).toEqual({ kind: 'neither' });
    expect(both('unknown', 'pending').options[0].decision).toBe('unknown');
  });
});

describe('relance 1 (R1) : l’exemple recommandé des parties prenantes couvre les demandes de changement', () => {
  it('« Méthode par phases » : la matrice RACI a une ligne pour les demandes de changement ; la phrase des ajouts le dit ; aucune lettre posée', async () => {
    // Méthode par phases 1.6.0 : sans parties prenantes (la 1.7.0 de D-352 porte déjà l'exemple).
    const { phasesMethod_1_6_0: phasesMethod } = await import('../../src/core/methods/builtin');
    const { withRecommendedStakeholders, recommendedStakeholderAdditions, resolveStakeholdersConfig } = await import('../../src/core/stakeholders');
    const after = withRecommendedStakeholders(phasesMethod);
    expect(resolveStakeholdersConfig(after).config!.raci).toEqual({ activityTypes: ['livrable', 'action', 'changement'] });
    expect(recommendedStakeholderAdditions(phasesMethod)).toContain('tableau « Qui fait quoi » sur « Livrables », « Actions », « Demandes de changement »');
    // L'exemple ne règle que les lignes : sur un projet qui suit la méthode, la matrice réelle a une ligne pour la demande, sans aucune lettre,
    // et la comparaison dit « Aucun « A » » plutôt qu'un approbateur inventé.
    const { computeRaciMatrix } = await import('../../src/core/stakeholders');
    const el = (id: string, typeKey: string, state: string) => ({ id, ref: id.toUpperCase(), title: id, typeKey, state, fields: {}, rev: 1, deletedAt: null }) as never;
    const items = [el('c1', 'changement', 'demandee'), el('pp1', 'partie_prenante', 'identifiee')];
    const matrix = computeRaciMatrix(after, resolveStakeholdersConfig(after).config!, items, [], { scope: 'all' });
    const row = matrix.rows.find((r) => r.activity.id === 'c1')!;
    expect(row.cells.map((c) => c.letters)).toEqual([[]]);
    expect(row.empty).toBe(true);
    // Code de l'écran chargé à l'exécution (`tsconfig.node.json` n'a pas les types du DOM), comme l'essai d'intégration.
    const REPORT = '../../src/renderer/features/changes/report';
    const { approverOf } = (await import(REPORT)) as { approverOf: (...a: unknown[]) => unknown };
    expect(approverOf(after, items, [], { id: 'c1', typeKey: 'changement' })).toEqual({ kind: 'none' });
  });
});
