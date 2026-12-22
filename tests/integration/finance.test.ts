/**
 * Module Finance via l'API réelle (SQLite temporaire), sur une méthode de test créée par l'API avec la
 * configuration recommandée : totaux recalculés après modification et transition, cycle d'achat, capacités
 * tracées dans l'historique, surcharge, persistance après réouverture, erreurs.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { testEnv, type TestEnv } from '../helpers/backend';
import { personIdOf, setCapacity } from '../helpers/capacite';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.finance', name: 'Méthode de test finance' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: draft.key })).id;
});
afterEach(() => vi.useRealTimers()); // R5-D1 (a), BAO-4 relance 6 : horloge rendue après chaque essai.
afterEach(() => env.cleanup());

const createLine = (title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title, fields });
const budget = () => app.call('finance.budget', { projectId });

describe('budget et achats (UC-18)', () => {
  it('totaux, écarts et explications ; recalcul après modification et transition', async () => {
    const b1 = await createLine('Serveurs', { categorie: 'materiel', montant_prevu: 10000 });
    const b2 = await createLine('Licences', { categorie: 'logiciel', montant_prevu: 3000 });
    let s = await budget();
    expect(s.totals).toEqual({ planned: 13000, committed: 0, actual: 0 });
    expect(s.explanations.find((e) => e.key === 'committed')!.text).toContain('2 lignes sans montant, comptées pour 0');

    // Cycle d'achat : commander exige le montant engagé (condition de la méthode).
    await expect(app.call('items.transition', { id: b1.id, rev: b1.rev, to: 'commandee' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    const b1u = await app.call('items.update', { id: b1.id, rev: b1.rev, fields: { montant_engage: 12500 } });
    expect(b1u.fields.reste_a_engager).toBe(-2500);
    const b1c = await app.call('items.transition', { id: b1.id, rev: b1u.rev, to: 'commandee' });
    s = await budget();
    expect(s.totals.committed).toBe(12500);
    expect(s.variances.committed).toBe(500);
    expect(s.alerts.map((a) => a.message)).toEqual([
      'Seuil d’alerte atteint : le total commandé (12 500,00 €) atteint 96 % du prévu (seuil : 90 %).',
      'B-1 « Serveurs » : commandé 12 500,00 € supérieur au prévu 10 000,00 €.',
    ]);
    expect(s.byState.map((g) => [g.label, g.count])).toEqual([
      ['Demandée', 1],
      ['Commandée', 1],
    ]);

    // Annulation : la ligne sort des totaux, reste visible et expliquée.
    await app.call('items.transition', { id: b2.id, rev: b2.rev, to: 'annulee', comment: 'Licences mutualisées' });
    s = await budget();
    expect(s.totals).toEqual({ planned: 10000, committed: 12500, actual: 0 });
    expect(s.alerts[0]!.message).toBe('Dépassement : le total commandé (12 500,00 €) dépasse le total prévu (10 000,00 €) de 2 500,00 €.');
    expect(s.explanations.find((e) => e.key === 'planned')!.text).toContain('1 ligne annulée, non comptée');
    expect(s.lines.find((l) => l.id === b2.id)).toMatchObject({ excluded: true, stateLabel: 'Annulée' });

    // Réception puis paiement (montant réalisé exigé).
    const b1r = await app.call('items.transition', { id: b1.id, rev: b1c.rev, to: 'receptionnee' });
    const b1p = await app.call('items.update', { id: b1.id, rev: b1r.rev, fields: { montant_realise: 12400 } });
    await app.call('items.transition', { id: b1.id, rev: b1p.rev, to: 'payee' });
    s = await budget();
    expect(s.totals.actual).toBe(12400);
    expect(s.byState.map((g) => g.label)).toEqual(['Payée', 'Annulée (exclu des totaux)']);
  });

  it('compare à l’enveloppe de la fiche projet', async () => {
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.update', { id: projectId, rev: p.rev, fields: { enveloppe_budgetaire: 5000 } });
    await createLine('Prestation', { categorie: 'prestation', montant_prevu: 6000 });
    const s = await budget();
    expect(s.envelope).toEqual({ label: 'Enveloppe budgétaire', value: 5000 });
    expect(s.alerts.map((a) => a.message)).toContain('Le total prévu (6 000,00 €) dépasse « Enveloppe budgétaire » (5 000,00 €).');
  });

  it('méthode sans bloc : non configuré ; validation du bloc via l’API', async () => {
    const simple = (await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple', methodVersion: '1.3.0' })).id;
    expect(await app.call('finance.config', { projectId: simple })).toEqual({ config: null, source: 'none', issues: [] });
    expect((await app.call('finance.budget', { projectId: simple })).configured).toBe(false);
    expect((await app.call('finance.workload', { projectId: simple })).configured).toBe(false);
    expect((await app.call('finance.validateConfig', { block: { budget: { types: [{ typeKey: 'x' }] } } })).issues[0]!.message).toBe(
      'Le type « x » doit désigner au moins un montant (prévu, commandé ou payé).',
    );
  });
});

describe('ressources et charge (UC-18)', () => {
  const createAction = (title: string, fields: Record<string, string | number>) => app.call('items.create', { projectId, typeKey: 'action', title, fields });

  const call = (m: string, p?: unknown) => app.call(m as never, p as never) as Promise<unknown>;

  it('D-328 : capacité de la fiche de la personne, surcharge signalée, journal ; retrait de la capacité', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    await createAction('Analyse', { responsable: 'Alice', charge: 4, debut: '2026-10-05', echeance: '2026-10-06' });
    const a2 = await createAction('Recette', { responsable: 'Alice', charge: 3, echeance: '2026-10-09' });
    let w = await app.call('finance.workload', { projectId });
    expect(w.resources.map((r) => [r.label, r.total, r.capacity])).toEqual([['Alice', 7, null]]);
    expect(w.alerts).toEqual([]);

    const alice = await personIdOf(call, 'Alice');
    const caps = await app.call('resources.setCapacity', { personId: alice, unit: 'j', period: 'week', capacity: 5 });
    expect(caps.map((c) => [c.name, c.capacity, c.unit, c.period])).toEqual([['Alice', 5, 'j', 'week']]);
    w = await app.call('finance.workload', { projectId });
    expect(w.alerts.map((a) => a.message)).toEqual(['Surcharge : Alice — Semaine du 05/10/2026 : 7 j pour une capacité de 5 j (dépassement de 2 j).']);
    const ev = app.requireSession().db.get<{ entity_kind: string; entity_id: string; action: string; data: string }>("SELECT entity_kind, entity_id, action, data FROM events WHERE entity_kind = 'resource_capacity' ORDER BY rowid DESC LIMIT 1");
    expect(ev).toMatchObject({ entity_kind: 'resource_capacity', entity_id: alice, action: 'resources.capacity_set' });
    expect(JSON.parse(ev!.data)).toMatchObject({ summary: 'Capacité de Alice : 5 j par semaine', unit: 'j', period: 'week' });

    // Terminer une action retire sa charge (objets non terminés seulement).
    await app.call('items.transition', { id: a2.id, rev: a2.rev, to: 'terminee' });
    w = await app.call('finance.workload', { projectId });
    expect(w.alerts).toEqual([]);

    // Même valeur : aucune écriture ; retrait : personne sans capacité.
    const count = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'resource_capacity'")!.n;
    const before = count();
    await app.call('resources.setCapacity', { personId: alice, unit: 'j', period: 'week', capacity: 5 });
    expect(count()).toBe(before);
    expect(await app.call('resources.setCapacity', { personId: alice, unit: 'j', period: 'week', capacity: null })).toEqual([]);
    expect(count()).toBe(before + 1);
    expect((await app.call('finance.workload', { projectId })).resources.map((r) => [r.label, r.capacity])).toEqual([['Alice', null]]);
  });

  it('capacité saisie en j par semaine, méthode passée en h par mois : non appliquée, signalée, jamais convertie (EC-26)', async () => {
    await createAction('Analyse', { responsable: 'Alice', charge: 4, echeance: '2026-10-06' });
    await setCapacity(call, 'Alice', 5);
    // Nouvelle version de la méthode : la charge se compte en heures par mois ; le projet y migre explicitement.
    const v2 = await app.call('methods.createDraft', { from: { key: 'test.finance', version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(v2.definition);
    const finance = def.modules!.finance as { workload: { unit: string; period: string } };
    finance.workload = { ...finance.workload, unit: 'h', period: 'month' };
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
    await app.call('methods.publish', { key: v2.key, version: v2.version });
    const { project } = await app.call('projects.get', { id: projectId });
    await app.call('projects.migrate', { id: projectId, rev: project.rev, toVersion: v2.version });

    let w = await app.call('finance.workload', { projectId });
    expect(w).toMatchObject({ unit: 'h', period: 'month' });
    expect(w.resources.map((r) => [r.label, r.capacity])).toEqual([['Alice', null]]);
    expect(w.ignoredCapacities).toEqual([{ resource: 'Alice', capacity: 5, unit: 'j', period: 'week' }]);
    expect(w.alerts).toEqual([]);

    // Capacité saisie en h par mois : appliquée ; celle en j par semaine reste (une par unité et par période), sans être dite ici.
    await setCapacity(call, 'Alice', 120, 'h', 'month');
    w = await app.call('finance.workload', { projectId });
    expect(w.resources.map((r) => [r.label, r.capacity])).toEqual([['Alice', 120]]);
    expect(w.ignoredCapacities).toEqual([]);
    expect((await app.call('resources.capacities')).map((c) => [c.name, c.capacity, c.unit, c.period])).toEqual([
      ['Alice', 120, 'h', 'month'],
      ['Alice', 5, 'j', 'week'],
    ]);
  });

  it('refuse une capacité invalide ou une personne inconnue, sans rien écrire', async () => {
    const alice = await personIdOf(call, 'Alice');
    await expect(app.call('resources.setCapacity', { personId: alice, unit: 'j', period: 'week', capacity: -1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('resources.setCapacity', { personId: alice, unit: '  ', period: 'week', capacity: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('resources.setCapacity', { personId: 'inconnu', unit: 'j', period: 'week', capacity: 1 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await app.call('resources.capacities')).toEqual([]);
  });

  it('persiste capacités, budget et charge après fermeture et réouverture', async () => {
    // R5-D1 (a), BAO-4 relance 6 : horloge fixée (seule `Date`), lundi 5 octobre 2026, 10 h du poste — l’essai suppose ce jour ;
    // sans elle, ses dates passées rendent l’élément « non planifié » (D-264, question 4).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 5, 10, 0, 0) });
    await createLine('Serveurs', { categorie: 'materiel', montant_prevu: 1000, montant_engage: 1500 });
    await createAction('Analyse', { responsable: 'Bob', charge: 6, echeance: '2026-10-09' });
    await setCapacity(call, 'Bob', 4);
    const b = await budget();
    const w = await app.call('finance.workload', { projectId });
    expect(w.alerts).toHaveLength(1);
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await budget()).toEqual(b);
    expect(await app.call('finance.workload', { projectId })).toEqual(w);
  });
});
