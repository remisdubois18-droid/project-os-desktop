/**
 * D-1237 — lissage, report et glissement avec une tâche découpée, et choix partiel (UC-16, UC-18, UC-21). Noyau pur, valeurs écrites à la main d'après
 * février et mars 2027 (lundi à vendredi, aucun jour férié).
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { unheldText } from '../../src/core/domain/link-holds';
import type { ShiftLink } from '../../src/core/domain/successor-shift';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance, workloadDaysResolver } from '../../src/core/finance';
import { levelingUnheld, levelTasksOf, proposeLeveling } from '../../src/core/leveling/leveling';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeSharedWorkload } from '../../src/core/portfolio';
import { simulateDependencySlip } from '../../src/core/portfolio/dependency-slip';
import { levelShared } from '../../src/core/portfolio/shared-leveling';
import { simulateWorkloadScenario, type WorkloadScenarioBase } from '../../src/core/portfolio/workload-scenario';
import { unheldAfterAdopt } from '../../src/core/whatif/variant-holds';
import type { VariantChange } from '../../src/core/whatif/variant';

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.d1237', version: '1.0.0' });
const state = resolveFinanceConfig(def);
const calendars = { team: null, people: [], project: null };
const team = calendarFor(null, calendars).calendar;
const days = workloadDaysResolver({ calendars });

const t = (id: string, who: string, charge: number, debut: string, echeance: string, over: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey: 'action', ref: id.toUpperCase(), title: id, state: 'a_faire', fields: { responsable: who, ...(charge ? { charge } : {}), debut, echeance }, provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null, ...over }) as unknown as Item;

function level(items: Item[], links: ShiftLink[], capacities: Record<string, number>) {
  const workload = computeWorkloadDetailed(def, state, items, capacities, { calendars }).summary;
  const tasks = levelTasksOf(def, items, state.config?.workload, () => false, () => null);
  const r = proposeLeveling({ workload, tasks, links, calendar: team, days, today: '2027-01-04' });
  if (r.status !== 'ok') throw new Error(r.status);
  return { r, basis: { tasks, links, calendar: team } };
}

/** « Aménager », découpée en « tables » et « affiches » la même semaine pour Claire ; « Former » attend la tâche découpée. */
const salle = (parentEnd = '2027-02-05') => [
  t('salle', '', 0, '2027-02-01', parentEnd),
  t('tables', 'Claire', 5, '2027-02-01', '2027-02-05', { parentId: 'salle' }),
  t('affiches', 'Claire', 3, '2027-02-01', '2027-02-03', { parentId: 'salle' }),
  t('former', 'Dan', 2, '2027-02-08', '2027-02-09'),
];
const wait: ShiftLink[] = [{ pred: 'salle', succ: 'former' }];

describe('D-1237 : un lien posé sur une tâche découpée vaut pour ses sous-tâches', () => {
  it('lissage : la suivante est repoussée avec la sous-tâche, et la fin du projet qui recule est dite', () => {
    const { r } = level(salle(), wait, { Claire: 5, Dan: 5 });
    const p = r.proposals.find((x) => x.id === 'affiches')!;
    expect(p).toMatchObject({ margin: 'end', after: { start: '2027-02-08', end: '2027-02-10' }, followers: [{ id: 'former', after: { start: '2027-02-11', end: '2027-02-12' } }] });
    expect(r.initial).toEqual([]);
  });

  it('lissage : les dates propres d’une tâche découpée ne reculent pas la fin du projet', () => {
    expect(level(salle('2027-06-30'), wait, { Claire: 5, Dan: 5 }).r.proposals.find((x) => x.id === 'affiches')!.margin).toBe('end');
  });

  const base = (): WorkloadScenarioBase => ({
    projects: [{ project: { id: 'p', name: 'Salle' } as Project, def, items: salle() }],
    period: 'week',
    capacities: ['Claire', 'Dan'].map((resource) => ({ resource, unit: 'j', period: 'week' as const, capacity: 5, updatedAt: '', updatedBy: '' })),
    includeClosed: false,
    asOf: '2027-01-04',
    links: wait,
  });

  it('lissage entre projets : même réponse, rien dans les marges', () => {
    const b = base();
    const r = levelShared(b, { resource: 'Claire', unit: 'j' }, computeSharedWorkload(b.projects, 'week', b.capacities, false, undefined, null, b.asOf));
    expect([r.within, r.beyond]).toEqual([[], [{ kind: 'postpone', itemId: 'affiches', workdays: 5 }]]);
  });

  it('report simulé : la suivante de la tâche découpée bouge aussi', () => {
    const r = simulateWorkloadScenario(base(), { resource: 'Claire', unit: 'j', options: [{ changes: [{ kind: 'postpone', itemId: 'affiches', workdays: 5 }] }] });
    const p = r.options[0]!.projects[0]!;
    expect(p.moves.map((m) => [m.itemId, m.role, m.after.start, m.after.end])).toEqual([
      ['affiches', 'lead', '2027-02-08', '2027-02-10'],
      ['former', 'follower', '2027-02-11', '2027-02-12'],
    ]);
    expect([p.endBefore, p.endAfter]).toEqual(['2027-02-09', '2027-02-12']);
  });

  it('glissement simulé : le lien de la tâche découpée est suivi, et celui qui y arrive déplace ses sous-tâches', () => {
    const items = [...salle(), t('livrer', 'Eve', 1, '2027-01-25', '2027-01-29')];
    const slipLinks = [
      { id: 'l1', projectId: 'p', pred: 'livrer', succ: 'salle', createdAt: '2027-01-02T10:00:00Z', createdBy: 'Eve' },
      { id: 'l2', projectId: 'p', pred: 'salle', succ: 'former', createdAt: '2027-01-02T10:00:00Z', createdBy: 'Eve' },
    ];
    const r = simulateDependencySlip({
      startId: 'livrer',
      workdays: 2,
      projects: [{ project: { id: 'p', name: 'Salle' } as Project, def, items, days: new Map(items.map((i) => [i.id, { calendar: team, mention: null }])) }],
      links: slipLinks,
    });
    if (r.status !== 'ok') throw new Error(r.text);
    expect(r.projects[0]!.moves.map((m) => [m.itemId, m.after.start, m.after.end]).sort()).toEqual([
      ['affiches', '2027-02-03', '2027-02-05'],
      ['former', '2027-02-10', '2027-02-11'],
      ['livrer', '2027-01-27', '2027-02-02'],
      ['tables', '2027-02-03', '2027-02-09'],
    ]);
    expect(r.links.map((l) => [l.linkId, l.outcome, l.text])).toEqual([
      ['l1', 'moved', 'repoussé avec ses sous-éléments'],
      ['l2', 'moved', 'repoussé de 2 jours de travail'],
    ]);
  });
});

describe('D-1237 : un choix partiel qui ne tient plus une dépendance le dit', () => {
  // Écrire (Claire) puis traduire (Dan), surchargés la même semaine ; la fin du projet est loin.
  const items = [
    t('autre', 'Claire', 4, '2027-02-01', '2027-02-05'),
    t('ecrire', 'Claire', 2, '2027-02-01', '2027-02-02'),
    t('divers', 'Dan', 4, '2027-02-01', '2027-02-05'),
    t('traduire', 'Dan', 3, '2027-02-03', '2027-02-05'),
    t('fin', 'Eve', 1, '2027-03-26', '2027-03-26'),
  ];
  const links: ShiftLink[] = [{ pred: 'ecrire', succ: 'traduire' }];
  const move = (id: string, d: number, before: [string, string], after: [string, string], followers: string[] = []) => ({
    id, ref: id.toUpperCase(), title: id, days: d, before: { start: before[0], end: before[1] }, after: { start: after[0], end: after[1] },
    margin: 'free' as const, resource: '', period: '', reason: '', started: false, followers: followers.map((f) => ({ id: f, ref: f, title: f, days: 1, before: { start: '', end: '' }, after: { start: '', end: '' } })),
  });
  const { basis } = level(items, links, { Claire: 5, Dan: 5, Eve: 5 });
  const proposals = [move('traduire', 5, ['2027-02-03', '2027-02-05'], ['2027-02-10', '2027-02-12']), move('ecrire', 5, ['2027-02-01', '2027-02-02'], ['2027-02-08', '2027-02-09'])];

  it('nomme la dépendance, les jours qui manquent, ce qu’il faut cocher et ce qu’il faut décocher', () => {
    const unheld = levelingUnheld(basis, proposals, new Set(['ecrire']));
    expect(unheld).toEqual([{ pred: 'ecrire', succ: 'traduire', days: 5, add: ['traduire'], drop: ['ecrire'] }]);
    expect(unheldText(unheld, (id) => id.toUpperCase())).toBe('TRADUIRE, qui attend ECRIRE : il manque 5 jours de travail.');
    expect(levelingUnheld(basis, proposals, new Set(['ecrire', 'traduire']))).toEqual([]);
    expect(levelingUnheld(basis, proposals, new Set(['traduire']))).toEqual([]);
  });

  it('un lien déjà en retard n’est pas reproché au choix, sauf s’il s’aggrave', () => {
    const late: ShiftLink[] = [{ pred: 'traduire', succ: 'ecrire' }];
    expect(levelingUnheld({ ...basis, links: late }, proposals, new Set())).toEqual([]);
    expect(levelingUnheld({ ...basis, links: late }, proposals, new Set(['ecrire']))).toEqual([]);
    expect(levelingUnheld({ ...basis, links: late }, proposals, new Set(['traduire']))).toHaveLength(1);
  });

  it('variante reprise en partie : dates sans celles de la suivante, puis dépendance ajoutée sans ses dates', () => {
    const real: Link[] = [{ id: 'l', projectId: 'p', fromId: 'traduire', toId: 'ecrire', kind: 'depends_on', createdAt: '', createdBy: '' }];
    const dates = (id: string, from: [string, string], to: [string, string]): VariantChange => ({
      key: `d:${id}`, kind: 'dates', itemId: id, from: { start: from[0], end: from[1] }, to: { start: to[0], end: to[1] }, now: { debut: from[0], echeance: from[1] }, fields: { debut: to[0], echeance: to[1] }, stale: false,
    });
    const ecrire = dates('ecrire', ['2027-02-01', '2027-02-02'], ['2027-02-08', '2027-02-09']);
    const traduire = dates('traduire', ['2027-02-03', '2027-02-05'], ['2027-02-10', '2027-02-12']);
    const added: VariantChange = { key: 'a:n', kind: 'link-added', pred: 'autre', succ: 'traduire', to: { type: 'fs', lag: 0 } };
    const unheld = (chosen: VariantChange[]) => unheldAfterAdopt({ def, items, links: real, chosen, calendarOf: () => team });
    expect(unheld([ecrire])).toEqual([{ pred: 'ecrire', succ: 'traduire', days: 5 }]);
    expect(unheld([ecrire, traduire])).toEqual([]);
    expect(unheld([])).toEqual([]);
    expect(unheld([added])).toEqual([{ pred: 'autre', succ: 'traduire', days: 3 }]);
    expect(unheld([added, traduire])).toEqual([]);
  });
});
