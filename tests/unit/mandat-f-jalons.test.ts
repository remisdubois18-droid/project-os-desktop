/**
 * Tranche X-F2 du mandat D-288 (extension F, EXT-F-3) — « quel jalon risque de glisser ? » : `computeMilestoneWatch` (noyau, une seule
 * règle) rend les jalons dépassés ou proches et la sortie d'étape dépassée ou proche (lignes du centre de rappels, sans seconde règle
 * d'horizon), puis les jalons menacés par un prédécesseur en retard (conflits rendus par `buildEdges`, règle du Gantt du lot 1, jamais
 * recalculés). Accès limité : une extrémité masquée, réduite ou de remplacement ne fait rien apparaître.
 *
 * Calendrier du lundi au vendredi ; aujourd'hui : lundi 7 décembre 2026. Données fictives.
 */
import { describe, expect, it } from 'vitest';
import type { DependencyEdge } from '../../src/core/contracts/api/portfolio';
import type { Item, Link, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { maskDependencyOverview } from '../../src/core/access/masking';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { buildEdges, replacementEnd, type EdgeContext } from '../../src/core/portfolio/dependencies';
import { computeMilestoneWatch, computeReminders, LATE_PREDECESSOR_KINDS, type ReminderProject } from '../../src/core/reminders/compute';

const TODAY = '2026-12-07';
const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const calOf = () => week;

const def = {
  objectTypes: [
    { key: 'tache', label: 'Tâche', pluralLabel: 'Tâches', traits: ['action'], fields: [], roles: { start: 'debut', due: 'echeance', assignee: 'qui' }, workflow: 'wf' },
    { key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', traits: ['milestone'], fields: [], roles: { date: 'le', assignee: 'qui' }, workflow: 'wf' },
    // Jalon daté par une échéance : un jalon passé est pris par le groupe « En retard » des rappels.
    { key: 'jalon_du', label: 'Jalon contractuel', pluralLabel: 'Jalons contractuels', traits: ['milestone'], fields: [], roles: { due: 'le', assignee: 'qui' }, workflow: 'wf' },
  ],
  workflows: [
    {
      key: 'wf',
      initial: 'afaire',
      states: [
        { key: 'afaire', label: 'À faire', category: 'todo' },
        { key: 'fini', label: 'Terminé', category: 'done' },
        { key: 'annule', label: 'Annulé', category: 'cancelled' },
      ],
    },
  ],
  phases: [{ key: 'cadrage', label: 'Cadrage' }],
  views: [],
} as unknown as MethodDefinition;

const projectP = { id: 'p', name: 'Médiathèque', status: 'active' } as Project;
const projectQ = { id: 'q', name: 'Réseau', status: 'active' } as Project;

const item = (id: string, typeKey: string, fields: Record<string, unknown>, extra: Partial<Item> = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: `Élément ${id}`, state: 'afaire', fields, phase: null, rev: 1, deletedAt: null, ...extra }) as unknown as Item;
const dep = (succ: string, pred: string, projectId = 'p'): Link =>
  ({ id: `l-${succ}-${pred}`, projectId, fromId: succ, toId: pred, kind: 'depends_on', createdAt: '2026-12-01T08:00:00Z', createdBy: 'Camille' }) as Link;

function edgesOf(items: Item[], links: Link[]): DependencyEdge[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const ctx: EdgeContext = { item: (id) => (byId.has(id) ? { item: byId.get(id)!, def, project: byId.get(id)!.projectId === 'q' ? projectQ : projectP } : null), calendarOf: () => week };
  return buildEdges(links, ctx, TODAY);
}

const project = (items: Item[], extra: Partial<ReminderProject> = {}): ReminderProject => ({ id: 'p', name: 'Médiathèque', definition: def, items, ...extra });

describe('EXT-F-3 — jalons dépassés et proches : les lignes du centre de rappels, avec projet et responsable', () => {
  const passe = item('j1', 'jalon', { le: '2026-12-02', qui: 'Bruno Morel' });
  const proche = item('j2', 'jalon', { le: '2026-12-09', qui: 'Carla Petit' });
  const loin = item('j3', 'jalon', { le: '2027-02-01', qui: 'Bruno Morel' });
  const contractuel = item('j4', 'jalon_du', { le: '2026-12-01' });
  const fini = item('j5', 'jalon', { le: '2026-12-01' }, { state: 'fini' });

  it('dépassé (y compris le jalon daté par une échéance que « En retard » a pris), proche ; ni lointain ni terminé', () => {
    const lines = computeMilestoneWatch([project([passe, proche, loin, contractuel, fini])], TODAY, calOf);
    expect(lines.map((l) => [l.ref, l.reason, l.assignee, l.projectName])).toEqual([
      ['J4', 'overdue', null, 'Médiathèque'],
      ['J1', 'overdue', 'Bruno Morel', 'Médiathèque'],
      ['J2', 'soon', 'Carla Petit', 'Médiathèque'],
    ]);
    expect(lines.every((l) => l.threats.length === 0)).toBe(true);
  });

  it('même horizon et même compte que le centre de rappels (aucune seconde règle)', () => {
    const projects = [project([passe, proche, loin])];
    const reminders = computeReminders(projects, TODAY, calOf).groups.find((g) => g.key === 'milestones')!.lines;
    const watch = computeMilestoneWatch(projects, TODAY, calOf);
    expect(watch.map(({ reason: _r, assignee: _a, threats: _t, ...line }) => line)).toEqual(reminders);
    // Le quatrième jour de travail n'est plus « proche » (SOON_DAYS = 3) : lundi 7 → vendredi 11 décembre.
    const vendredi = item('j6', 'jalon', { le: '2026-12-11' });
    const jeudi = item('j7', 'jalon', { le: '2026-12-10' });
    expect(computeMilestoneWatch([project([vendredi, jeudi])], TODAY, calOf).map((l) => l.ref)).toEqual(['J7']);
  });

  it('frontière « dépassé / proche » : un jalon ou une sortie d’étape prévus aujourd’hui restent « proches » (dépassé = date avant aujourd’hui)', () => {
    const duJour = item('j0', 'jalon', { le: TODAY, qui: 'Carla Petit' });
    const veille = item('jv', 'jalon', { le: '2026-12-06' });
    const phases = { current: 'cadrage', phases: [{ key: 'cadrage', label: 'Cadrage', status: 'active' as const, plannedEnd: TODAY }] };
    const lines = computeMilestoneWatch([project([duJour, veille], { phases })], TODAY, calOf);
    expect(lines.map((l) => [l.ref, l.days, l.reason])).toEqual([
      ['JV', -1, 'overdue'],
      [null, 0, 'soon'],
      ['J0', 0, 'soon'],
    ]);
  });

  it('sortie de l’étape courante dépassée ou proche : une ligne sans élément ; copie partielle : rien', () => {
    const phases = { current: 'cadrage', phases: [{ key: 'cadrage', label: 'Cadrage', status: 'active' as const, plannedEnd: '2026-12-08' }] };
    const lines = computeMilestoneWatch([project([], { phases })], TODAY, calOf);
    expect(lines).toMatchObject([{ itemId: null, phaseKey: 'cadrage', title: 'Sortie de l’étape « Cadrage »', reason: 'soon', assignee: null, threats: [] }]);
    expect(computeMilestoneWatch([project([passe, proche], { phases, copy: true })], TODAY, calOf)).toEqual([]);
  });
});

describe('EXT-F-3 — jalons menacés par un prédécesseur en retard (conflits du lot 1, jamais recalculés)', () => {
  const amont = item('a1', 'tache', { debut: '2026-11-20', echeance: '2026-12-03', qui: 'Dora' });
  const jalon = item('j3', 'jalon', { le: '2027-02-01', qui: 'Bruno Morel' });

  it('jalon lointain aval d’un amont en retard : ligne « menacé », avec le prédécesseur et le texte de l’onglet « Dépendances »', () => {
    const edges = edgesOf([amont, jalon], [dep('j3', 'a1')]);
    expect(edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_overdue']);
    const lines = computeMilestoneWatch([project([amont, jalon])], TODAY, calOf, edges);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ ref: 'J3', reason: 'threatened', assignee: 'Bruno Morel', date: '2027-02-01', group: 'milestones' });
    expect(lines[0]!.threats).toEqual([{ itemId: 'a1', projectId: 'p', ref: 'A1', title: 'Élément a1', message: edges[0]!.conflicts[0]!.message }]);
    expect(lines[0]!.work).toBeDefined(); // compte en jours de travail, comme une ligne des rappels
  });

  it('jalon proche et menacé : une seule ligne (« proche »), le prédécesseur attaché ; prédécesseur qui finit après le jalon : retenu', () => {
    const proche = item('j2', 'jalon', { le: '2026-12-09' });
    const tard = item('a2', 'tache', { debut: '2026-12-07', echeance: '2026-12-15' });
    const edges = edgesOf([proche, tard], [dep('j2', 'a2')]);
    expect(edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_due']);
    const lines = computeMilestoneWatch([project([proche, tard])], TODAY, calOf, edges);
    expect(lines.map((l) => [l.ref, l.reason, l.threats.map((t) => t.ref)])).toEqual([['J2', 'soon', ['A2']]]);
  });

  it('amont annulé ou supprimé, amont terminé, aval qui n’est pas un jalon, jalon terminé : rien', () => {
    const annule = item('a3', 'tache', { echeance: '2026-12-01' }, { state: 'annule' });
    const finiAmont = item('a4', 'tache', { echeance: '2026-12-01' }, { state: 'fini' });
    const tacheAval = item('t1', 'tache', { debut: '2027-01-04', echeance: '2027-01-08' });
    const jalonFini = item('j8', 'jalon', { le: '2027-02-01' }, { state: 'fini' });
    const items = [amont, annule, finiAmont, tacheAval, jalonFini, jalon];
    const edges = edgesOf(items, [dep('j3', 'a3'), dep('j3', 'a4'), dep('t1', 'a1'), dep('j8', 'a1')]);
    expect(edges.flatMap((e) => e.conflicts.map((c) => c.kind)).sort()).toEqual(['upstream_cancelled', 'upstream_overdue']);
    expect(LATE_PREDECESSOR_KINDS).not.toContain('upstream_cancelled');
    expect(computeMilestoneWatch([project(items)], TODAY, calOf, edges)).toEqual([]);
  });

  it('prédécesseur d’un autre projet lu en clair : retenu, nommé avec son projet ; arête d’un autre projet aval : ignorée', () => {
    const ailleurs = item('b1', 'tache', { echeance: '2026-12-01' }, { projectId: 'q' });
    const jalonQ = item('jq', 'jalon', { le: '2027-03-01' }, { projectId: 'q' });
    const edges = edgesOf([ailleurs, jalon, jalonQ, amont], [dep('j3', 'b1'), dep('jq', 'a1', 'q')]);
    const lines = computeMilestoneWatch([project([jalon, amont])], TODAY, calOf, edges);
    expect(lines.map((l) => l.ref)).toEqual(['J3']);
    expect(lines[0]!.threats[0]!.message).toContain('(projet Réseau)');
  });

  it('accès limité : amont masqué (même projet), réduit ou de remplacement (autre projet) — ni ligne, ni titre, ni retard', () => {
    const secret = item('s1', 'tache', { echeance: '2026-12-01' }, { title: 'Amont confidentiel' } as Partial<Item>);
    const secretQ = item('s2', 'tache', { echeance: '2026-12-01' }, { projectId: 'q', title: 'Amont d’un projet illisible' } as Partial<Item>);
    const items = [secret, secretQ, jalon];
    const overview = { today: TODAY, projectId: 'p', edges: edgesOf(items, [dep('j3', 's1'), dep('j3', 's2')]), conflictCount: 2, rules: [] };
    expect(overview.edges.every((e) => e.conflicts.some((c) => c.kind === 'upstream_overdue'))).toBe(true);
    // Le compte lit le jalon, pas les deux amonts : `portfolio.dependencies` les rend masqué (même projet) et réduit (autre projet).
    const masked = maskDependencyOverview(overview, (end) => end.itemId === 'j3');
    expect(masked.edges.map((e) => e.upstream.nature).sort()).toEqual(['masked', 'replacement']);
    expect(masked.edges.find((e) => e.upstream.nature === 'masked')!.conflicts.map((c) => c.kind)).toEqual(['upstream_overdue']); // le genre reste (MC21-K-4)
    const lines = computeMilestoneWatch([project(items)], TODAY, calOf, masked.edges);
    expect(lines).toEqual([]);
    expect(JSON.stringify(lines)).not.toContain('confidentiel');
    // Extrémité de remplacement d'une copie (charge du lien) : jamais un retard.
    const remplace: DependencyEdge = { ...overview.edges[0]!, upstream: replacementEnd({ itemId: 's1', projectId: 'p', ref: 'S1', title: 'Amont', stateLabel: null, category: 'todo', deleted: false, computedAt: '' }) };
    expect(computeMilestoneWatch([project(items)], TODAY, calOf, [remplace])).toEqual([]);
  });

  it('jalon menacé sans date : retenu, à la fin, sans compte de jours', () => {
    const sansDate = item('j9', 'jalon', { qui: 'Bruno Morel' });
    const proche = item('j2', 'jalon', { le: '2026-12-09' });
    const edges = edgesOf([amont, sansDate], [dep('j9', 'a1')]);
    const lines = computeMilestoneWatch([project([amont, sansDate, proche])], TODAY, calOf, edges);
    expect(lines.map((l) => [l.ref, l.reason, l.date, l.days, l.work])).toEqual([
      ['J2', 'soon', '2026-12-09', 2, expect.anything()],
      ['J9', 'threatened', null, null, undefined],
    ]);
  });
});
