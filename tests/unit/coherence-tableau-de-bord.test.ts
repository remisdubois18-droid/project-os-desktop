/**
 * Un même fait, une même règle : « En retard » et « À venir » lisent les mêmes éléments (tous les types à échéance, coherence-12), un
 * jalon dont la date est passée est dit au tableau de bord, au portefeuille et dans leurs fichiers (coherence-8), et l'export reprend
 * l'encart « À venir » (coherence-11).
 */
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { dashboardExportPlan, dashboardPrintDocument } from '../../src/core/documents/dashboard-print';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dashboardCardLabel, defaultDashboard } from '../../src/core/domain/dashboard';
import { dueThisWeek } from '../../src/core/domain/my-work-week';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { computeProjectRow, computeTotals, type ProjectInput } from '../../src/core/portfolio';

const TODAY = '2026-12-23';
let n = 0;
const item = (typeKey: string, state: string | null, fields: Item['fields'], title: string): Item => ({
  id: `i-${++n}`,
  projectId: 'p',
  typeKey,
  ref: `X-${n}`,
  title,
  state,
  fields,
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  deletedAt: null,
});
const titles = (list: readonly { title: string }[]) => list.map((e) => e.title);
const project = (over: Partial<Project> = {}): Project => ({ id: 'p', code: null, name: 'Site', description: '', methodKey: simpleMethod.key, methodVersion: simpleMethod.version, status: 'active', fields: {}, currentPhase: null, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, ...over });
const row = (def: MethodDefinition, items: Item[], over: Partial<ProjectInput> = {}) =>
  computeProjectRow({ project: project(), methodName: def.name, def, items, phases: null, lastEvent: null, dependencyConflicts: 0, ...over }, TODAY);

const DATED = [
  item('action', 'a_faire', { echeance: '2026-12-28' }, 'Action à venir'),
  item('action', 'bloquee', { echeance: '2026-12-26' }, 'Action bloquée'),
  item('action', 'terminee', { echeance: '2026-12-29' }, 'Action terminée'),
  item('risque', 'identifie', { echeance_traitement: '2026-12-27' }, 'Risque à venir'),
  item('probleme', 'ouvert', { echeance: '2026-12-23' }, 'Problème du jour'),
  item('risque', 'identifie', { echeance_traitement: '2026-12-20' }, 'Risque en retard'),
  item('action', 'bloquee', { echeance: '2026-12-18' }, 'Action bloquée en retard'),
  item('action', 'a_faire', {}, 'Action sans échéance'),
];

describe('« En retard » et « À venir » : la même liste de types (coherence-12)', () => {
  it('un risque et un problème qui arrivent à échéance sont annoncés ; un élément bloqué reste dans « Blocages »', () => {
    const c = computeCockpit(simpleMethod, DATED, TODAY);
    expect(titles(c.overdue)).toEqual(['Action bloquée en retard', 'Risque en retard']);
    expect(titles(c.upcoming)).toEqual(['Problème du jour', 'Risque à venir', 'Action à venir']);
  });

  it('« À faire cette semaine » de « Mon travail » lit la même échéance', () => {
    expect(titles(dueThisWeek(simpleMethod, DATED, TODAY, '2026-12-27'))).toEqual(['Problème du jour', 'Action bloquée', 'Risque à venir']);
  });
});

const LATE = item('mise_en_production', 'preparee', { debut: '2026-12-18' }, 'Ouverture au public');
const OLDER = item('mise_en_production', 'preparee', { debut: '2026-12-10' }, 'Bascule technique');
const NEXT = item('mise_en_production', 'preparee', { debut: '2027-01-15' }, 'Deuxième ouverture');

describe('jalon dont la date est passée (coherence-8)', () => {
  it('le tableau de bord le connaît, du plus ancien au plus récent ; le prochain reste celui à venir', () => {
    const c = computeCockpit(simpleMethod, [LATE, OLDER, NEXT], TODAY);
    expect(titles(c.lateMilestones)).toEqual(['Bascule technique', 'Ouverture au public']);
    expect(c.nextMilestone?.title).toBe('Deuxième ouverture');
    expect(computeCockpit(simpleMethod, [{ ...LATE, state: 'transmise' }], TODAY).lateMilestones).toEqual([]);
  });

  it('le portefeuille dit la même chose, et le compte', () => {
    const late = row(simpleMethod, [LATE, NEXT]);
    expect(late.nextMilestone).toMatchObject({ applicable: true, value: { label: 'Ouverture au public', date: '2026-12-18', late: true, source: 'item', item: { title: 'Ouverture au public' } } });
    expect(computeTotals([late]).find((t) => t.key === 'lateMilestones')).toMatchObject({ label: 'Jalons dépassés', value: '1', projectIds: ['p'] });
    // Projet clôturé : plus d'alerte, comme pour la fin d'une étape.
    expect(row(simpleMethod, [LATE, NEXT], { project: project({ status: 'closed' }) }).nextMilestone).toMatchObject({ value: { label: 'Deuxième ouverture', late: false } });
  });

  it('méthode à étapes : une étape dans les temps ne cache pas un jalon dépassé', () => {
    const phases = (plannedEnd: string) => ({ phases: phasesMethod.phases.map((p, i) => ({ key: p.key, label: p.label, plannedEnd: i === 0 ? plannedEnd : null })), current: phasesMethod.phases[0]!.key, milestoneLabel: 'Lancement décidé' });
    const onTime = row(phasesMethod, [LATE], { phases: phases('2027-02-01') });
    expect(onTime.nextMilestone).toMatchObject({ value: { label: 'Ouverture au public', late: true, source: 'item' } });
    expect(onTime.tabs.nextMilestone).toBe('cockpit');
    // L'étape elle-même en retard reste dite la première.
    const lateStage = row(phasesMethod, [LATE], { phases: phases('2026-12-01') });
    expect(lateStage.nextMilestone).toMatchObject({ value: { label: 'Lancement décidé', late: true, source: 'phase' } });
    expect(lateStage.tabs.nextMilestone).toBe('phases');
  });
});

describe('export du tableau de bord (coherence-11)', () => {
  const plan = dashboardExportPlan({ def: simpleMethod, moduleData: {}, overlay: null, methodVersion: simpleMethod.version });
  const print = (items: Item[], projectActive = true) => {
    const cockpit = computeCockpit(simpleMethod, items, TODAY);
    const doc = dashboardPrintDocument({ projectName: 'Site', projectCode: null, today: TODAY, projectActive, def: simpleMethod, cockpit, items, cards: plan.cards, omitted: plan.omitted, footer: '' });
    return { cockpit, table: (start: string) => doc.tables.find((t) => t.heading?.startsWith(start)) };
  };

  it('« À venir » est un encart, entre « En retard » et « Décisions attendues »', () => {
    expect(defaultDashboard(simpleMethod).slice(0, 4).map((c) => dashboardCardLabel(simpleMethod, c))).toEqual(['Blocages', 'En retard', 'À venir', 'Décisions attendues']);
    const { table } = print(DATED);
    expect(table('À venir')).toMatchObject({ heading: 'À venir (3)' });
    expect(table('À venir')!.rows.map((r) => r[1])).toEqual(['Problème du jour', 'Risque à venir', 'Action à venir']);
  });

  it('« En retard » : le nombre écrit est celui de l’écran, élément bloqué compris', () => {
    const { cockpit, table } = print(DATED);
    expect(table('En retard')).toMatchObject({ heading: `En retard (${cockpit.overdue.length})` });
    expect(table('En retard')!.rows).toHaveLength(2);
  });

  it('un jalon dépassé est écrit, avant le prochain ; projet clôturé : plus d’alerte', () => {
    const { table } = print([LATE, NEXT]);
    expect(table('Jalons dépassés')).toMatchObject({ heading: 'Jalons dépassés (1)' });
    expect(table('Jalons dépassés')!.rows.map((r) => [r[1], r[5]])).toEqual([['Ouverture au public', '18/12/2026']]);
    expect(table('Prochain jalon')!.rows.map((r) => r[1])).toEqual(['Deuxième ouverture']);
    expect(print([LATE, NEXT], false).table('Jalons dépassés')).toBeUndefined();
  });
});
