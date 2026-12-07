/**
 * MANDAT-AUTONOMIE, lot 1, tranche L1-A — Gantt et portefeuille : même règle de dépendance, par le service réel (SQLite temporaire).
 *
 * Le Gantt est calculé sur les données que l'écran lit (`items.list`, `links.list`, `workcal.get`) avec le modèle et le calcul de
 * l'écran (`buildGanttModel`, `criticalPath`, `calendarFor`) ; le portefeuille par `portfolio.dependencies` et `portfolio.overview`.
 * Cas du mandat : A du lundi 7 au mardi 8 décembre 2026, B du mardi 8 au mercredi 9, fin → début sans décalage, lundi à vendredi.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { criticalPath } from '../../src/core/domain/critical-path';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const TODAY = '2026-12-07';

let env: TestEnv;
let app: BackendApp;
let p: string;
let q: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  p = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'exemple.simple_pilotage' })).id;
  q = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const action = (projectId: string, title: string, debut: string, echeance: string, responsable?: string) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance, ...(responsable ? { responsable } : {}) } });
const depends = (projectId: string, down: Item, up: Item) => app.call('links.create', { projectId, fromId: down.id, toId: up.id, kind: 'depends_on' });

/** Retards du Gantt du projet, calculés comme l'écran : jours de l'équipe, sinon ceux de la personne en charge. */
async function ganttLate(projectId: string): Promise<{ succ: string; pred: string; days: number }[]> {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const items = await app.call('items.list', { projectId });
  const links = await app.call('links.list', { projectId, kind: 'depends_on' });
  const calendars = calendarsOf(await app.call('workcal.get', {}));
  const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links, phases: null });
  const team = calendarFor(null, calendars).calendar;
  const cpm = criticalPath({ tasks: model.cpmTasks.map((t) => ({ ...t, calendar: t.assignee ? calendarFor(t.assignee, calendars).calendar : null })), links: model.cpmLinks, calendar: team });
  const ref = new Map(items.map((i) => [i.id, i.ref]));
  return cpm.lateLinks.map((l) => ({ succ: ref.get(l.succ)!, pred: ref.get(l.pred)!, days: l.days }));
}
const portfolioKinds = async (projectId?: string) => (await app.call('portfolio.dependencies', { today: TODAY, ...(projectId ? { projectId } : {}) })).edges.map((e) => e.conflicts.map((c) => c.kind));
const overviewCount = async (projectId: string) => (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === projectId)!.dependencyConflicts;

describe('cas du mandat, par le service', () => {
  it('B au mardi 8 : 1 jour de retard au Gantt, 1 conflit au portefeuille (onglet, vue d’ensemble, synthèse)', async () => {
    const a = await action(p, 'Préparer', '2026-12-07', '2026-12-08');
    const b = await action(p, 'Basculer', '2026-12-08', '2026-12-09');
    await depends(p, b, a);
    expect(await ganttLate(p)).toEqual([{ succ: b.ref, pred: a.ref, days: 1 }]);
    expect(await portfolioKinds(p)).toEqual([['upstream_after_start']]);
    expect(await portfolioKinds()).toEqual([['upstream_after_start']]);
    expect(await overviewCount(p)).toBe(1);
    const view = await app.call('portfolio.dependencies', { today: TODAY, projectId: p });
    expect(view.conflictCount).toBe(1);
    expect(view.edges[0]!.conflicts[0]!.message).toContain('(1 jour de travail de retard)');
  });

  it('B déplacé au mercredi 9 : aucun retard, aucun conflit', async () => {
    const a = await action(p, 'Préparer', '2026-12-07', '2026-12-08');
    const b = await action(p, 'Basculer', '2026-12-08', '2026-12-09');
    await depends(p, b, a);
    await app.call('items.update', { id: b.id, rev: b.rev, fields: { debut: '2026-12-09' } });
    expect(await ganttLate(p)).toEqual([]);
    expect(await portfolioKinds(p)).toEqual([[]]);
    expect(await overviewCount(p)).toBe(0);
  });

  it('A finit un vendredi : B au lundi est valide dans les deux vues', async () => {
    const a = await action(p, 'Préparer', '2026-12-10', '2026-12-11');
    const b = await action(p, 'Basculer', '2026-12-14', '2026-12-15');
    await depends(p, b, a);
    expect(await ganttLate(p)).toEqual([]);
    expect(await portfolioKinds(p)).toEqual([[]]);
  });
});

describe('calendrier individuel lu par le serveur', () => {
  // A finit le samedi 12 ; B commence le samedi 12. L'équipe ne travaille pas le samedi ; Paule, si.
  beforeEach(async () => {
    await app.call('workcal.setPerson', { account: null, name: 'Paule', rhythms: [], off: [], worked: [{ from: '2026-12-12', to: '2026-12-12', part: 'day' }] });
  });

  it('A confiée à Paule : le samedi compte pour le lien, 1 jour de retard dans les deux vues', async () => {
    const a = await action(p, 'Préparer', '2026-12-10', '2026-12-12', 'Paule');
    const b = await action(p, 'Basculer', '2026-12-12', '2026-12-15');
    await depends(p, b, a);
    expect(await ganttLate(p)).toEqual([{ succ: b.ref, pred: a.ref, days: 1 }]);
    expect(await portfolioKinds(p)).toEqual([['upstream_after_start']]);
  });

  it('A confiée à une personne sans jours notés (jours de l’équipe) : aucun conflit dans les deux vues', async () => {
    const a = await action(p, 'Préparer', '2026-12-10', '2026-12-12', 'Jean');
    const b = await action(p, 'Basculer', '2026-12-12', '2026-12-15', 'Paule');
    await depends(p, b, a);
    expect(await ganttLate(p)).toEqual([]);
    expect(await portfolioKinds(p)).toEqual([[]]);
  });

  it('dépendance entre deux projets : jours du responsable de l’amont', async () => {
    const a = await action(q, 'Installer', '2026-12-10', '2026-12-12', 'Paule');
    const b = await action(p, 'Basculer', '2026-12-12', '2026-12-15');
    await depends(p, b, a);
    expect(await portfolioKinds(p)).toEqual([['upstream_after_start']]);
    expect(await overviewCount(p)).toBe(1);
  });
});

describe('dépendance entre deux projets, cas du mandat', () => {
  it('amont dans un autre projet : même conflit qu’à l’intérieur d’un projet', async () => {
    const a = await action(q, 'Installer', '2026-12-07', '2026-12-08');
    const b = await action(p, 'Basculer', '2026-12-08', '2026-12-09');
    await depends(p, b, a);
    expect(await portfolioKinds(p)).toEqual([['upstream_after_start']]);
    expect(await portfolioKinds(q)).toEqual([['upstream_after_start']]);
    await app.call('items.update', { id: b.id, rev: b.rev, fields: { debut: '2026-12-09' } });
    expect(await portfolioKinds(p)).toEqual([[]]);
  });
});

describe('jalons et dates manquantes', () => {
  it('décision (jalon : seule date) le 8, B au 8 : 1 jour de retard dans les deux vues ; B au 9 : aucun', async () => {
    const d = await app.call('items.create', { projectId: p, typeKey: 'decision', title: 'Go', fields: { date_decision: '2026-12-08' } });
    const b = await action(p, 'Basculer', '2026-12-08', '2026-12-09');
    await depends(p, b, d);
    expect(await ganttLate(p)).toEqual([{ succ: b.ref, pred: d.ref, days: 1 }]);
    expect(await portfolioKinds(p)).toEqual([['upstream_after_start']]);
    await app.call('items.update', { id: b.id, rev: b.rev, fields: { debut: '2026-12-09' } });
    expect(await ganttLate(p)).toEqual([]);
    expect(await portfolioKinds(p)).toEqual([[]]);
  });

  it('amont sans date : aucun retard, aucun conflit', async () => {
    const a = await app.call('items.create', { projectId: p, typeKey: 'action', title: 'Sans date' });
    const b = await action(p, 'Basculer', '2026-12-08', '2026-12-09');
    await depends(p, b, a);
    expect(await ganttLate(p)).toEqual([]);
    expect(await portfolioKinds(p)).toEqual([[]]);
  });
});
