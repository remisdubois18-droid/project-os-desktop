/**
 * D-328 (audit US-012 / DATA-04, suites des limites de D-319) contre le vrai serveur :
 * - une seule capacité par personne, rangée sur sa fiche : saisie une fois, la même dans l'onglet « Charge » de chaque projet, dans la charge
 *   partagée et sur la fiche ; tracée au Journal ; un nom ne suffit pas (fiche inconnue refusée) ;
 * - le renommage d'une fiche réécrit aussi les rôles de projet, les responsables des cases de listes de contrôle et les personnes des étapes
 *   « Affecter » des boutons ; une fiche encore citée là ne se retire pas, et le message dit où ;
 * - à l'écriture, ces champs portent le nom exact d'une fiche (nom inconnu : fiche inscrite ; autre écriture : remplacée).
 * Données fictives.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { personIdOf, setCapacity } from '../helpers/capacite';
import { setupSort, VIEW } from './t6-tri-montage';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const caller = (a: BackendApp) => (m: string, p?: unknown) => a.call(m as never, p as never) as Promise<unknown>;
const names = async (a: BackendApp) => (await a.call('people.list')).people.map((p) => p.name);

function rolesMethod(): MethodDefinition {
  const d = structuredClone(phasesMethod);
  return { ...d, key: 'essai.roles', version: '1.0.0', name: 'Méthode à rôles (essai)', projectRoles: [{ key: 'sponsor', label: 'Sponsor' }] };
}

async function workspace() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return a;
}

describe('D-328 : une seule capacité, sur la fiche de la personne', () => {
  it('saisie une fois : identique dans deux projets, dans la charge partagée et sur la fiche ; tracée ; retirée partout', async () => {
    const a = await workspace();
    const method = pilotageSimpleMethod();
    await a.call('methods.importDefinition', { definition: method });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
    const beta = await a.call('projects.create', { name: 'Beta', methodKey: method.key, fields: {} });
    await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Câbler', fields: { responsable: 'Claire', charge: 2, echeance: '2030-01-08' } });
    await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Tester', fields: { responsable: 'Claire', charge: 1, echeance: '2030-01-09' } });
    const id = await personIdOf(caller(a), 'Claire');
    const saved = await a.call('resources.setCapacity', { personId: id, unit: ' j ', period: 'week', capacity: 4 });
    expect(saved.map((c) => [c.name, c.unit, c.period, c.capacity])).toEqual([['Claire', 'j', 'week', 4]]);
    const inProject = async (projectId: string) => (await a.call('finance.workload', { projectId })).resources.find((r) => r.resource === 'Claire')!.capacity;
    expect(await inProject(alpha.id)).toBe(4);
    expect(await inProject(beta.id)).toBe(4);
    const shared = await a.call('portfolio.workload', { period: 'week' });
    expect(shared.groups[0]!.resources.find((r) => r.resource === 'Claire')!.capacity).toBe(4);
    expect((await a.call('resources.person', { personId: id })).capacities.map((c) => c.capacity)).toEqual([4]);
    const journal = a.requireSession().db.all<{ entity_kind: string; data: string }>("SELECT entity_kind, data FROM events WHERE action = 'resources.capacity_set'");
    expect(journal.map((e) => [e.entity_kind, JSON.parse(e.data).summary])).toEqual([['resource_capacity', 'Capacité de Claire : 4 j par semaine']]);
    // Même valeur : rien n'est écrit.
    await a.call('resources.setCapacity', { personId: id, unit: 'j', period: 'week', capacity: 4 });
    expect(a.requireSession().db.all("SELECT 1 FROM events WHERE action = 'resources.capacity_set'")).toHaveLength(1);
    await setCapacity(caller(a), 'Claire', null);
    expect(await inProject(alpha.id)).toBeNull();
    expect(await a.call('resources.capacities')).toEqual([]);
  });

  it('une fiche inconnue est refusée ; une capacité hors bornes aussi', async () => {
    const a = await workspace();
    await expect(a.call('resources.setCapacity', { personId: '00000000-0000-4000-8000-000000000000', unit: 'j', period: 'week', capacity: 3 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const id = await personIdOf(caller(a), 'Lou');
    await expect(a.call('resources.setCapacity', { personId: id, unit: 'j', period: 'week', capacity: -1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(a.call('resources.setCapacity', { personId: id, unit: '', period: 'week', capacity: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('renommer la fiche garde sa capacité', async () => {
    const a = await workspace();
    await setCapacity(caller(a), 'Lou', 3);
    const id = await personIdOf(caller(a), 'Lou');
    await a.call('people.rename', { id, name: 'Louise' });
    expect((await a.call('resources.capacities')).map((c) => [c.name, c.capacity])).toEqual([['Louise', 3]]);
  });
});

describe('D-328 : rôles de projet, cases et boutons suivent la fiche', () => {
  it('rôle de projet : nom inscrit à l’écriture, réécrit au renommage, retrait refusé tant qu’il est cité', async () => {
    const a = await workspace();
    await a.call('methods.importDefinition', { definition: rolesMethod() });
    const p = await a.call('projects.create', { name: 'Refonte', methodKey: 'essai.roles', methodVersion: '1.0.0' });
    await a.call('phases.assignRole', { projectId: p.id, roleKey: 'sponsor', person: '  Dominique Durand ' });
    expect(await names(a)).toContain('Dominique Durand');
    const id = await personIdOf(caller(a), 'Dominique Durand');
    await expect(a.call('people.remove', { id })).rejects.toThrow(/rôle/);
    await a.call('people.rename', { id, name: 'Dominique Durand-Lefort' });
    const roles = (await a.call('phases.overview', { projectId: p.id })).roles!;
    expect(roles.find((r) => r.key === 'sponsor')!.person).toBe('Dominique Durand-Lefort');
    // L'ancien nom est une autre écriture : l'écrire donne le nom de la fiche.
    await a.call('phases.assignRole', { projectId: p.id, roleKey: 'sponsor', person: 'Dominique Durand' });
    expect((await a.call('phases.overview', { projectId: p.id })).roles!.find((r) => r.key === 'sponsor')!.person).toBe('Dominique Durand-Lefort');
    await a.call('phases.assignRole', { projectId: p.id, roleKey: 'sponsor', person: null });
    await a.call('people.remove', { id });
    expect(await names(a)).not.toContain('Dominique Durand-Lefort');
  });

  it('responsable d’une case et personne d’une étape de bouton : inscrits à l’écriture, réécrits au renommage et à la fusion, retrait refusé', async () => {
    const w = await setupSort();
    env = w.env;
    const a = w.app;
    const list = (await a.call('checklist.addList', { itemId: w.alice.id, title: 'Avant' })).lists.at(-1)!;
    const cl = await a.call('checklist.add', { itemId: w.alice.id, text: 'Relire', listId: list.id });
    const caseId = cl.lists.find((l) => l.id === list.id)!.entries[0]!.id;
    await a.call('checklist.setDetails', { id: caseId, assignee: 'Nina', dueOn: null });
    const spec = { target: { kind: 'card' }, steps: [{ kind: 'assignee', who: 'person', name: 'Nina' }] };
    await a.call('automation.saveButton', { projectId: w.one.project.id, viewKey: VIEW, scope: 'card', title: 'Confier', spec: spec as never });
    expect(await names(a)).toContain('Nina');
    const nina = await personIdOf(caller(a), 'Nina');
    await expect(a.call('people.remove', { id: nina })).rejects.toThrow(/case|bouton/);
    await a.call('people.rename', { id: nina, name: 'Nina Roux' });
    const assigneeOf = async () => (await a.call('checklist.list', { itemId: w.alice.id }))!.lists.flatMap((l) => l.entries).find((e) => e.id === caseId)!.assignee;
    const stepName = async () => {
      const st = await a.call('automation.list', { projectId: w.one.project.id });
      return (st.buttons[0]!.spec!.steps[0] as { name?: string }).name;
    };
    expect(await assigneeOf()).toBe('Nina Roux');
    expect(await stepName()).toBe('Nina Roux');
    // Fusion dans une autre fiche (l'ancienne écriture « Nina » d'abord détachée : une fusion ne déplace qu'une écriture) : même réécriture.
    await a.call('people.unmerge', { id: nina, alias: 'Nina' });
    await a.call('people.add', { name: 'Nina R.' });
    await a.call('people.merge', { keep: 'Nina R.', absorb: 'Nina Roux', confirmed: true });
    expect(await assigneeOf()).toBe('Nina R.');
    expect(await stepName()).toBe('Nina R.');
  });
});
