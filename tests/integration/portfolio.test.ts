/**
 * Portefeuille (UC-21) via l'API réelle (SQLite temporaire) : trois projets de méthodes différentes (méthodes
 * simple et par phases avec risques, budget et charge d'exemple appliqués explicitement, `builtin.blank`),
 * indicateurs recalculés après modification et
 * transition, dépendance entre projets créée puis conflit détecté et résolu, charge partagée avec capacité tracée,
 * projet clôturé exclu par défaut, persistance après réouverture, erreurs.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { setCapacity } from '../helpers/capacite';

const TODAY = '2026-09-26';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let simple: string;
let phased: string;
let blank: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  // Configurations d'exemple non validées : appliquées explicitement, jamais par les méthodes fournies.
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  simple = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'exemple.simple_pilotage' })).id;
  phased = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'exemple.phases_pilotage' })).id;
  blank = (await app.call('projects.create', { name: 'Vierge', methodKey: 'builtin.blank' })).id;
});
afterEach(() => vi.useRealTimers()); // R5-D1, BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => env.cleanup());

const overview = (includeClosed?: boolean) => app.call('portfolio.overview', { today: TODAY, ...(includeClosed !== undefined ? { includeClosed } : {}) });
const row = async (projectId: string): Promise<PortfolioProjectRow> => (await overview()).rows.find((r) => r.projectId === projectId)!;

describe('indicateurs du portefeuille', () => {
  it('trois méthodes : indicateurs selon la méthode, « non applicable » avec raison, onglets sources', async () => {
    const o = await overview();
    expect(o.rows.map((r) => [r.name, r.methodKey, r.methodVersion])).toEqual([
      ['Infrastructure', 'exemple.simple_pilotage', '1.0.0'],
      ['Messagerie', 'exemple.phases_pilotage', '1.0.0'],
      ['Vierge', 'builtin.blank', '1.1.0'],
    ]);
    const [inf, mes, vie] = o.rows as [PortfolioProjectRow, PortfolioProjectRow, PortfolioProjectRow];
    expect(inf.phase.applicable).toBe(false);
    expect(mes.phase).toMatchObject({ applicable: true, value: { key: 'cadrage', position: 1, count: 3 } });
    expect(mes.nextMilestone).toMatchObject({ applicable: true, value: { source: 'phase' } });
    expect(vie.risks).toMatchObject({ applicable: false, reason: 'Sans objet : la méthode n’a pas de registre des risques.' });
    expect(vie.budget.applicable).toBe(false);
    expect(inf.risks).toMatchObject({ applicable: true, value: { open: 0 } });
    expect(inf.lastActivity?.summary).toBe('Création du projet');
    expect(o.totals.map((t) => t.key)).toContain('dependencyConflicts');
    expect(o.rules[0]).toContain('Seuls les projets actifs');
  });

  it('recalcul après modification et transition', async () => {
    const a = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Commander', fields: { echeance: '2026-09-01' } });
    await app.call('items.create', { projectId: simple, typeKey: 'decision', title: 'Choisir le fournisseur' });
    await app.call('items.create', { projectId: simple, typeKey: 'risque', title: 'Retard fournisseur', fields: { probabilite: 'probable', impact: 'fort' } });
    await app.call('items.create', { projectId: simple, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000, montant_engage: 1200 } });
    let r = await row(simple);
    expect(r.overdue).toMatchObject({ applicable: true, value: [{ ref: a.ref }] });
    expect(r.pendingDecisions.applicable && r.pendingDecisions.value).toHaveLength(1);
    expect(r.risks.applicable && r.risks.value.open).toBe(1);
    expect(r.risks.applicable && r.risks.value.highest).not.toBeNull();
    expect(r.budget).toMatchObject({ applicable: true, value: { planned: 1000, committed: 1200, overrun: true } });
    // D-422 (FUN-N23) : la décision n'entre plus dans l'avancement (seuls les types de travail).
    expect(r.progress).toMatchObject({ applicable: true, value: { done: 0, counted: 1 } });

    const done = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    expect(done.state).toBe('terminee');
    r = await row(simple);
    expect(r.overdue).toMatchObject({ applicable: true, value: [] });
    expect(r.progress).toMatchObject({ applicable: true, value: { done: 1, counted: 1, ratio: 1 } });
    expect(r.lastActivity?.summary).toBe(`Changement de statut : ${a.ref} « Commander »`);
    const total = (await overview()).totals.find((t) => t.key === 'progress')!;
    expect(total.value).toBe('100 %');
  });

  it('projet clôturé exclu par défaut, inclus par le filtre', async () => {
    const p = await app.call('projects.get', { id: blank });
    await app.call('projects.close', { id: blank, rev: p.project.rev, kind: 'approved', comment: 'Bilan fait' });
    const o = await overview();
    expect(o.rows.map((r) => r.name)).toEqual(['Infrastructure', 'Messagerie']);
    expect(o.excluded).toEqual({ count: 1, statuses: ['closed'] });
    const all = await overview(true);
    expect(all.rows.map((r) => [r.name, r.status])).toContainEqual(['Vierge', 'closed']);
    expect(all.excluded.count).toBe(0);
  });
});

describe('dépendances entre projets', () => {
  it('dépendance créée, conflit détecté puis résolu ; vues projet et portefeuille', async () => {
    const up = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Installer les serveurs', fields: { echeance: '2026-10-20' } });
    const down = await app.call('items.create', { projectId: phased, typeKey: 'action', title: 'Basculer la messagerie', fields: { debut: '2026-10-10', echeance: '2026-10-30' } });
    await app.call('links.create', { projectId: phased, fromId: down.id, toId: up.id, kind: 'depends_on' });

    const forProject = await app.call('portfolio.dependencies', { today: TODAY, projectId: phased });
    expect(forProject.edges).toHaveLength(1);
    const e = forProject.edges[0]!;
    expect(e).toMatchObject({ crossProject: true, downstream: { ref: down.ref, projectName: 'Messagerie' }, upstream: { ref: up.ref, projectName: 'Infrastructure' } });
    expect(e.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect(e.conflicts[0]!.message).toBe(
      `L’élément attendu ${up.ref} « Installer les serveurs » (projet Infrastructure) finit le 20/10/2026, après le début de l’élément qui l’attend ${down.ref} « Basculer la messagerie » (projet Messagerie) (10/10/2026).`,
    );
    // Le projet amont voit la dépendance entrante.
    expect((await app.call('portfolio.dependencies', { today: TODAY, projectId: simple })).edges.map((x) => x.linkId)).toEqual([e.linkId]);
    // Portefeuille : conflit compté dans le projet aval.
    expect((await row(phased)).dependencyConflicts).toBe(1);
    expect((await row(simple)).dependencyConflicts).toBe(0);
    expect((await app.call('portfolio.dependencies', { today: TODAY })).conflictCount).toBe(1);

    // Résolution : l'échéance amont est avancée.
    await app.call('items.update', { id: up.id, rev: up.rev, fields: { echeance: '2026-10-05' } });
    expect((await app.call('portfolio.dependencies', { today: TODAY, projectId: phased })).conflictCount).toBe(0);
    expect((await row(phased)).dependencyConflicts).toBe(0);

    // Annulation de l'amont : nouveau conflit, expliqué.
    const upNow = await app.call('items.get', { id: up.id });
    await app.call('items.transition', { id: up.id, rev: upNow.rev, to: 'annulee' });
    const again = await app.call('portfolio.dependencies', { today: TODAY, projectId: phased });
    expect(again.edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_cancelled']);

    // Retrait de la dépendance.
    await app.call('links.delete', { id: e.linkId });
    expect((await app.call('portfolio.dependencies', { today: TODAY, projectId: phased })).edges).toEqual([]);
  });

  it('cibles : objets des projets actifs, filtrées par texte, sans l’objet source', async () => {
    const a = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Installer les serveurs' });
    const b = await app.call('items.create', { projectId: phased, typeKey: 'action', title: 'Basculer' });
    await app.call('items.create', { projectId: blank, typeKey: 'action', title: 'Préparer' });
    const all = await app.call('portfolio.targets', { projectId: phased, fromId: b.id });
    expect(all.map((t) => t.itemId)).not.toContain(b.id);
    expect(all.map((t) => t.title)).toEqual(expect.arrayContaining(['Installer les serveurs', 'Préparer']));
    expect((await app.call('portfolio.targets', { projectId: phased, query: 'serveur' })).map((t) => t.itemId)).toEqual([a.id]);
    expect((await app.call('portfolio.targets', { projectId: phased, query: 'preparer' })).map((t) => t.title)).toEqual(['Préparer']);
    const p = await app.call('projects.get', { id: blank });
    await app.call('projects.close', { id: blank, rev: p.project.rev, kind: 'approved', comment: 'Bilan' });
    expect((await app.call('portfolio.targets', { projectId: phased, query: 'preparer' }))).toEqual([]);
  });
});

describe('charge partagée', () => {
  it('somme par ressource et période sur les projets, capacité partagée tracée, surcharge', async () => {
    // R5-D1 (b), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ; depuis que la
    // charge partagée suit la règle du retard, ses dates passées rendraient l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Claire', charge: 3, echeance: '2026-10-07' } });
    await app.call('items.create', { projectId: phased, typeKey: 'action', title: 'Bascule', fields: { responsable: 'Claire', charge: 4, echeance: '2026-10-08' } });
    await app.call('items.create', { projectId: phased, typeKey: 'action', title: 'Recette', fields: { responsable: 'Claire', charge: 1 } });
    let w = await app.call('portfolio.workload', { period: 'week' });
    expect(w.projects.map((p) => [p.projectName, p.configured])).toEqual([
      ['Infrastructure', true],
      ['Messagerie', true],
      ['Vierge', false],
    ]);
    const claire = () => w.groups[0]!.resources.find((r) => r.resource === 'Claire')!;
    expect(claire().cells.find((c) => c.period === '2026-10-05')).toMatchObject({ load: 7, overload: false });
    expect(claire().unscheduled).toBe(1);
    expect(w.groups[0]!.unscheduled.map((u) => [u.projectName, u.title])).toEqual([['Messagerie', 'Recette']]);

    await setCapacity((m, p) => app.call(m as never, p as never) as Promise<unknown>, ' Claire ', 5);
    expect(await app.call('resources.capacities')).toMatchObject([{ name: 'Claire', unit: 'j', period: 'week', capacity: 5, updatedBy: 'Testeur' }]);
    w = await app.call('portfolio.workload', { period: 'week' });
    expect(claire().cells.find((c) => c.period === '2026-10-05')).toMatchObject({ load: 7, overload: true });
    expect(w.alerts.map((a) => a.message)).toEqual(['Surcharge : Claire — Semaine du 05/10/2026 : 7 j sur 2 projets pour une capacité de 5 j (dépassement de 2 j).']);
    const ev = app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE action = 'resources.capacity_set' ORDER BY rowid DESC LIMIT 1");
    expect(JSON.parse(ev!.data)).toMatchObject({ summary: 'Capacité de Claire : 5 j par semaine' });

    // Mois : même charge, période commune ; la capacité hebdomadaire ne s'applique pas.
    const m = await app.call('portfolio.workload', { period: 'month' });
    expect(m.groups[0]!.resources.find((r) => r.resource === 'Claire')!.cells.map((c) => [c.period, c.load])).toEqual([['2026-10', 7]]);
    expect(m.alerts).toEqual([]);

    await setCapacity((m, p) => app.call(m as never, p as never) as Promise<unknown>, 'Claire', null);
    expect(await app.call('resources.capacities')).toEqual([]);
  });

  it('refuse une capacité négative ou une unité vide', async () => {
    const claire = (await app.call('people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
    await expect(app.call('resources.setCapacity', { personId: claire, unit: 'j', period: 'week', capacity: -1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('resources.setCapacity', { personId: claire, unit: '  ', period: 'week', capacity: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('portfolio.overview', { today: '26/09/2026' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('persistance', () => {
  it('indicateurs, dépendances et capacités identiques après fermeture et réouverture', async () => {
    // R5-D1 (b), BAO-4 relance 6 : horloge fixée (seule `Date`), mardi 1er septembre 2026, jour de l’échéance de l’élément, 10 h du poste — l’essai suppose ce jour ; depuis que la
    // charge partagée suit la règle du retard, ses dates passées rendraient l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 8, 1, 10, 0, 0) });
    const up = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Amont', fields: { echeance: '2026-09-01', responsable: 'Paul', charge: 2 } });
    const down = await app.call('items.create', { projectId: blank, typeKey: 'action', title: 'Aval' });
    await app.call('links.create', { projectId: blank, fromId: down.id, toId: up.id, kind: 'depends_on' });
    await setCapacity((m, p) => app.call(m as never, p as never) as Promise<unknown>, 'Paul', 1);
    const o = await overview();
    const d = await app.call('portfolio.dependencies', { today: TODAY });
    const w = await app.call('portfolio.workload', { period: 'week' });
    expect(d.edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_overdue']);
    expect(w.alerts).toHaveLength(1);
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await overview()).toEqual(o);
    expect(await app.call('portfolio.dependencies', { today: TODAY })).toEqual(d);
    expect(await app.call('portfolio.workload', { period: 'week' })).toEqual(w);
  });
});
