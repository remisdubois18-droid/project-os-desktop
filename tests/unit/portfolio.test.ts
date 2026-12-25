/**
 * Logique pure du portefeuille (UC-21) : indicateurs par projet selon la méthode (non applicable ≠ 0), synthèses
 * avec règle, conflits de dépendance expliqués, charge partagée sommée par ressource et par période.
 */
import { describe, expect, it } from 'vitest';
import type { Item, PhaseOverview, Project } from '../../src/core/contracts/entities';
import type { DependencyEnd, SharedCapacity } from '../../src/core/contracts/api/portfolio';
import { blankMethod } from '../../src/core/methods/builtin';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { computeProjectRow, computeSharedWorkload, computeTotals, dependencyConflicts, type ProjectInput } from '../../src/core/portfolio';

// Méthodes d'exemple (risques, budget, charge appliqués explicitement) : les méthodes fournies ne contiennent pas ces
// configurations tant qu'un humain ne les a pas validées (registre de décisions).
const simpleMethod = pilotageSimpleMethod();
const phasesMethod = pilotagePhasesMethod();

const TODAY = '2026-09-26';
let seq = 0;

function project(name: string, methodKey: string, methodVersion: string, fields: Project['fields'] = {}): Project {
  return {
    id: `p-${name}`,
    code: null,
    name,
    description: '',
    methodKey,
    methodVersion,
    status: 'active',
    fields,
    currentPhase: null,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    rev: 1,
  };
}

function item(p: Project, typeKey: string, state: string | null, fields: Item['fields'] = {}, title = `${typeKey} ${++seq}`): Item {
  return {
    id: `i-${++seq}`,
    projectId: p.id,
    typeKey,
    ref: `X-${seq}`,
    title,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    rev: 1,
    deletedAt: null,
  } as Item;
}

const input = (p: Project, def: ProjectInput['def'], items: Item[], phases: PhaseOverview | null = null): ProjectInput => ({
  project: p,
  methodName: def.name,
  def,
  items,
  phases,
  lastEvent: null,
  dependencyConflicts: 0,
});

describe('indicateurs par projet', () => {
  it('méthode simple : avancement du tableau de bord, retards, blocages, décisions, risques et budget', () => {
    const p = project('Simple', simpleMethod.key, simpleMethod.version, { enveloppe_budgetaire: 20000 });
    const items = [
      item(p, 'action', 'terminee'),
      item(p, 'action', 'en_cours', { echeance: '2026-09-01' }),
      item(p, 'action', 'bloquee'),
      item(p, 'action', 'annulee'),
      item(p, 'decision', 'a_instruire'),
      item(p, 'risque', 'identifie', { probabilite: 'probable', impact: 'critique', criticite: 12 }),
      item(p, 'risque', 'identifie', { probabilite: 'rare', impact: 'faible', criticite: 1 }),
      item(p, 'risque', 'clos', { criticite: 16 }),
      item(p, 'ligne_budgetaire', 'demande', { montant_prevu: 1000, montant_engage: 1500 }),
    ];
    const row = computeProjectRow(input(p, simpleMethod, items), TODAY);
    // Avancement : 1 terminée / 3 actions non annulées ; décisions hors de l'avancement (D-422, FUN-N23) ; risques et budget exclus.
    expect(row.progress).toMatchObject({ applicable: true, value: { done: 1, counted: 3 } });
    expect(row.overdue).toMatchObject({ applicable: true, value: [{ date: '2026-09-01' }] });
    expect(row.blocked.applicable && row.blocked.value).toHaveLength(1);
    expect(row.pendingDecisions.applicable && row.pendingDecisions.value).toHaveLength(1);
    expect(row.phase).toMatchObject({ applicable: false });
    expect(row.nextMilestone).toMatchObject({ applicable: false });
    expect(row.risks).toMatchObject({ applicable: true, value: { open: 2, unrated: 0, highest: { key: 'critique', count: 1, isTopOfScale: true } } });
    expect(row.budget).toMatchObject({ applicable: true, value: { currency: '€', planned: 1000, committed: 1500, overrun: true } });
    expect(row.tabs.risks).toBe('tab:raid');
    expect(row.tabs.budget).toBe('tab:finance');
  });

  it('méthode vierge : indicateurs sans objet « non applicables », jamais 0', () => {
    const p = project('Vierge', blankMethod.key, blankMethod.version);
    const row = computeProjectRow(input(p, blankMethod, [item(p, 'action', 'a_faire', { echeance: '2026-01-01' })]), TODAY);
    for (const k of ['phase', 'nextMilestone', 'blocked', 'pendingDecisions', 'risks', 'budget'] as const) {
      expect(row[k].applicable, k).toBe(false);
      expect(row[k].applicable === false && row[k].reason.length > 10).toBe(true);
    }
    expect(row.overdue).toMatchObject({ applicable: true, value: [{ date: '2026-01-01' }] });
    expect(row.progress).toMatchObject({ applicable: true, value: { done: 0, counted: 1, ratio: 0 } });
  });

  it('méthode à phases : phase courante et jalon de sortie', () => {
    const p = project('Étapes', phasesMethod.key, phasesMethod.version);
    const phases: PhaseOverview = {
      phases: phasesMethod.phases.map((ph, i) => ({
        key: ph.key,
        label: ph.label,
        status: i === 0 ? 'passed' : i === 1 ? 'active' : 'pending',
        enteredAt: null,
        exitedAt: null,
        plannedEnd: i === 1 ? '2026-12-15' : null,
      })),
      current: phasesMethod.phases[1]!.key,
      milestoneLabel: 'Recette prononcée',
      checks: [],
      canApprove: false,
      derogable: false,
      decisions: [],
    };
    const row = computeProjectRow(input(p, phasesMethod, [], phases), TODAY);
    expect(row.phase).toEqual({ applicable: true, value: { key: phasesMethod.phases[1]!.key, label: phasesMethod.phases[1]!.label, position: 2, count: 3 } });
    expect(row.nextMilestone).toEqual({ applicable: true, value: { label: 'Recette prononcée', date: '2026-12-15', late: false, item: null, source: 'phase' } });
    // Même règle que le tableau de bord : date prévue passée, projet actif → « date dépassée ».
    const late = computeProjectRow(input(p, phasesMethod, [], { ...phases, phases: phases.phases.map((x) => ({ ...x, plannedEnd: x.status === 'active' ? '2026-09-01' : null })) }), TODAY);
    expect(late.nextMilestone).toMatchObject({ applicable: true, value: { date: '2026-09-01', late: true } });
    expect(computeTotals([late]).find((t) => t.key === 'lateMilestones')).toMatchObject({ value: '1', projectIds: [p.id] });
    expect(computeProjectRow(input({ ...p, status: 'closed' }, phasesMethod, [], late.phase.applicable ? { ...phases, phases: phases.phases.map((x) => ({ ...x, plannedEnd: x.status === 'active' ? '2026-09-01' : null })) } : null), TODAY).nextMilestone).toMatchObject({ value: { late: false } });
    // Aucun objet : avancement applicable mais sans ratio ; aucun risque ouvert.
    expect(row.progress).toMatchObject({ applicable: true, value: { counted: 0, ratio: null } });
    expect(row.risks).toMatchObject({ applicable: true, value: { open: 0, highest: null } });
  });

  it('synthèses : projets non applicables exclus et signalés dans la règle, devises jamais additionnées', () => {
    const a = project('A', simpleMethod.key, simpleMethod.version);
    const b = project('B', blankMethod.key, blankMethod.version);
    const rows = [
      computeProjectRow(input(a, simpleMethod, [item(a, 'action', 'terminee'), item(a, 'ligne_budgetaire', 'demande', { montant_prevu: 500 })]), TODAY),
      computeProjectRow(input(b, blankMethod, [item(b, 'action', 'a_faire')]), TODAY),
    ];
    const totals = computeTotals(rows);
    const get = (k: string) => totals.find((t) => t.key === k)!;
    expect(get('projects').value).toBe('2');
    expect(get('progress').value).toBe('50 %');
    expect(get('risks').exclusion).toBe('1 projet est exclu (indicateur non applicable à sa méthode).');
    expect(get('budget:€').value).toContain('prévu 500,00 €');
    expect(get('budget:€').projectIds).toEqual([a.id]);
    expect(get('pendingDecisions').exclusion).toContain('non applicable');
  });

  it('projet clôturé ou archivé : l’avancement et les montants restent, ce qui n’est pas fini n’alerte plus, et le total le dit', () => {
    const items = (p: Project) => [item(p, 'action', 'terminee'), item(p, 'action', 'bloquee', { echeance: '2026-01-01' }), item(p, 'ligne_budgetaire', 'demande', { montant_prevu: 500 })];
    const rows = (['active', 'closed', 'archived'] as const).map((status) => {
      const p = { ...project(status, simpleMethod.key, simpleMethod.version), status };
      return computeProjectRow({ ...input(p, simpleMethod, items(p)), dependencyConflicts: 2 }, TODAY);
    });
    expect(rows.map((r) => (r.overdue.applicable ? r.overdue.value.length : r.overdue.reason))).toEqual([1, 'Sans objet : projet clôturé.', 'Sans objet : projet archivé.']);
    expect(rows.map((r) => [r.blocked.applicable, r.pendingDecisions.applicable, r.dependencyConflicts])).toEqual([[true, true, 2], [false, false, 0], [false, false, 0]]);
    expect(rows.map((r) => [r.progress, r.budget])).toEqual([0, 1, 2].map(() => [rows[0]!.progress, rows[0]!.budget]));
    const get = (k: string) => computeTotals(rows).find((t) => t.key === k)!;
    expect([get('overdue').exclusion, get('blocked').exclusion, get('budget:€').exclusion]).toEqual(['2 projets clôturés ou archivés ne comptent plus.', '2 projets clôturés ou archivés ne comptent plus.', undefined]);
    expect([get('overdue').value, get('blocked').value]).toEqual(['1', '1']);
  });
});

describe('conflits de dépendance', () => {
  const end = (over: Partial<DependencyEnd>): DependencyEnd => ({
    itemId: 'x',
    ref: 'A-1',
    title: 'T',
    deleted: false,
    typeLabel: 'Action',
    stateLabel: 'À faire',
    category: 'todo',
    start: null,
    due: null,
    projectId: 'p1',
    projectName: 'P1',
    projectStatus: 'active',
    ...over,
  });

  it('amont annulé, supprimé, en retard ; échéance après le début ou l’échéance de l’aval', () => {
    const down = end({ ref: 'B-1', projectId: 'p2', projectName: 'Messagerie', start: '2026-10-01', due: '2026-10-31' });
    expect(dependencyConflicts(down, end({ category: 'cancelled', stateLabel: 'Annulée' }), TODAY)).toEqual([
      { kind: 'upstream_cancelled', message: 'L’élément amont A-1 « T » (projet P1) est annulé (Annulée) : B-1 « T » (projet Messagerie) en dépend encore.' },
    ]);
    expect(dependencyConflicts(down, end({ deleted: true }), TODAY).map((c) => c.kind)).toEqual(['upstream_deleted']);
    expect(dependencyConflicts(down, end({ due: '2026-09-01' }), TODAY).map((c) => c.kind)).toEqual(['upstream_overdue']);
    const late = dependencyConflicts(down, end({ due: '2026-10-15' }), TODAY);
    expect(late.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect(late[0]!.message).toContain('(15/10/2026) dépasse le début de l’aval B-1');
    const noStart = { ...down, start: null };
    expect(dependencyConflicts(noStart, end({ due: '2026-11-15' }), TODAY).map((c) => c.kind)).toEqual(['upstream_after_due']);
  });

  it('aucun conflit : amont terminé, dates compatibles, aval terminé ou annulé', () => {
    const down = end({ ref: 'B-1', start: '2026-10-01' });
    expect(dependencyConflicts(down, end({ category: 'done', due: '2026-11-01' }), TODAY)).toEqual([]);
    expect(dependencyConflicts(down, end({ due: '2026-09-30' }), TODAY)).toEqual([]);
    expect(dependencyConflicts({ ...down, category: 'done' }, end({ category: 'cancelled' }), TODAY)).toEqual([]);
    expect(dependencyConflicts({ ...down, category: 'cancelled' }, end({ due: '2026-01-01' }), TODAY)).toEqual([]);
  });
});

describe('charge partagée', () => {
  const a = project('Alpha', simpleMethod.key, simpleMethod.version);
  const b = project('Beta', phasesMethod.key, phasesMethod.version);
  const c = project('Vierge', blankMethod.key, blankMethod.version);

  it('somme par ressource et période sur plusieurs projets, détail par projet et objet, surcharge, non planifiée', () => {
    const items = {
      a: [
        item(a, 'action', 'a_faire', { responsable: 'Claire', charge: 3, echeance: '2026-10-07' }, 'Serveurs'),
        item(a, 'action', 'terminee', { responsable: 'Claire', charge: 9, echeance: '2026-10-07' }),
        item(a, 'action', 'a_faire', { responsable: 'Claire', charge: 2 }, 'Sans date'),
      ],
      b: [item(b, 'action', 'en_cours', { responsable: ' Claire ', charge: 4, echeance: '2026-10-08' }, 'Bascule')],
    };
    const capacities: SharedCapacity[] = [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 5, updatedAt: '', updatedBy: '' }];
    const w = computeSharedWorkload(
      [
        { project: a, def: simpleMethod, items: items.a },
        { project: b, def: phasesMethod, items: items.b },
        { project: c, def: blankMethod, items: [] },
      ],
      'week',
      capacities,
    );
    expect(w.projects.map((p) => [p.projectName, p.configured])).toEqual([
      ['Alpha', true],
      ['Beta', true],
      ['Vierge', false],
    ]);
    expect(w.groups).toHaveLength(1);
    const g = w.groups[0]!;
    expect(g.unit).toBe('j');
    expect(g.periods.map((p) => p.key)).toEqual(['2026-10-05']);
    const claire = g.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.cells[0]).toMatchObject({ load: 7, overload: true });
    expect(claire.cells[0]!.contributions.map((x) => [x.projectName, x.title, x.load])).toEqual([
      ['Alpha', 'Serveurs', 3],
      ['Beta', 'Bascule', 4],
    ]);
    expect(claire.byProject).toEqual([
      { projectId: a.id, projectName: 'Alpha', total: 5 },
      { projectId: b.id, projectName: 'Beta', total: 4 },
    ]);
    expect(claire.unscheduled).toBe(2);
    expect(g.unscheduled.map((x) => x.title)).toEqual(['Sans date']);
    expect(w.alerts[0]!.message).toBe('Surcharge : Claire — Semaine du 05/10/2026 : 7 j sur 2 projets pour une capacité de 5 j (dépassement de 2 j).');
  });

  it('période mensuelle commune ; capacité d’une autre période ignorée', () => {
    const w = computeSharedWorkload(
      [{ project: a, def: simpleMethod, items: [item(a, 'action', 'a_faire', { responsable: 'Paul', charge: 10, debut: '2026-10-27', echeance: '2026-11-05' })] }],
      'month',
      [{ resource: 'Paul', unit: 'j', period: 'week', capacity: 1, updatedAt: '', updatedBy: '' }],
    );
    const paul = w.groups[0]!.resources[0]!;
    expect(w.groups[0]!.periods.map((p) => p.key)).toEqual(['2026-10', '2026-11']);
    expect(paul.cells.map((x) => x.load)).toEqual([5, 5]);
    expect(paul.capacity).toBeNull();
    expect(w.alerts).toEqual([]);
  });
});
