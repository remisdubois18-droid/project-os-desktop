/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e, L4.9-a) contre le vrai serveur — dette de charge visible dans la charge partagée
 * (`portfolio.workload`) et dans l'onglet « Charge » d'un projet (`finance.workload`).
 *
 * Jour du serveur fixé au mercredi 9 décembre 2026 (horloge simulée, `Date` seulement) : semaine du 7 au 13, sans jour férié.
 * - recette de l'extension C : 4 j de capacité partagée, 3 j prévus cette semaine, 2 j en retard → 1 j disponible ET 2 j à replanifier ;
 * - enveloppe du projet = sa capacité existante (R-12, choix de la session à confirmer) : disponible du projet dans sa cellule ;
 * - panne / donnée manquante : capacité partagée retirée → disponible non calculé, retard toujours dit ; lecture seule (aucun Journal) ;
 * - accès limité : un compte qui ne lit pas l'élément en retard n'en voit ni le titre, ni la charge, ni le total « en retard »,
 *   et un compte qui ne lit pas l'élément prévu n'en voit pas la charge dans la semaine courante.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SharedWorkload } from '../../src/core/contracts/api/portfolio';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const T0 = new Date(2026, 11, 9, 10, 0, 0);
const TODAY = '2026-12-09';
const WEEK = '2026-12-07';
const WS = { kind: 'workspace' } as const;
let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  env?.cleanup();
  env = undefined;
  vi.useRealTimers();
});

const db = (a: BackendApp) => a.requireSession().db;
const events = (a: BackendApp) => db(a).get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
const claireOf = (s: SharedWorkload) => s.groups[0]?.resources.find((r) => r.resource === 'Claire');

async function seeded() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const method = pilotageSimpleMethod();
  await a.call('methods.importDefinition', { definition: method });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: method.key, fields: {} });
  const action = (title: string, fields: Record<string, string | number>) => a.call('items.create', { projectId: alpha.id, typeKey: 'action', title, fields });
  const cablage = await action('Câblage', { responsable: 'Claire', charge: 3, echeance: TODAY });
  const ancien = await action('Ancien', { responsable: 'Claire', charge: 2, echeance: '2026-11-27' });
  const sansDate = await action('Sans date', { responsable: 'Claire', charge: 1 });
  await a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 4 });
  return { a, alpha, cablage, ancien, sansDate };
}

describe('mandat-l4-1 — recette de l’extension C sur le serveur', () => {
  it('charge partagée : 1 j disponible sur le plan ET 2 j à replanifier ; la charge sans date reste à part', async () => {
    const s = await seeded();
    const before = events(s.a);
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    const claire = claireOf(shared)!;
    expect(claire.current).toEqual({ label: 'Semaine du 07/12/2026', load: 3, capacity: 4, available: 1 });
    expect(claire.late).toBe(2);
    expect(claire.unscheduled).toBe(3);
    expect(claire.cells.find((c) => c.period === WEEK)).toMatchObject({ load: 3, overload: false, available: 1 });
    expect(shared.groups[0]!.unscheduled.map((x) => [x.title, x.load, x.late ?? false])).toEqual([
      ['Ancien', 2, true],
      ['Sans date', 1, false],
    ]);
    // La période du jour n'ajoute aucune date AAAA-MM-JJ à la réponse : seules les bornes des périodes du tableau y figurent.
    expect([...JSON.stringify(shared).matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]).filter((d) => !['2026-12-07', '2026-12-13'].includes(d))).toEqual([]);
    // Lecture pure : aucune écriture, aucun événement.
    expect(events(s.a)).toBe(before);
  }, 60_000);

  it('onglet « Charge » du projet : même retard ; l’enveloppe du projet (sa capacité, 2 j) donne −1 j disponible', async () => {
    const s = await seeded();
    await s.a.call('finance.setCapacity', { projectId: s.alpha.id, resource: 'Claire', capacity: 2 });
    const tab = await s.a.call('finance.workload', { projectId: s.alpha.id });
    const claire = tab.resources.find((r) => r.resource === 'Claire')!;
    expect(claire.cells.find((c) => c.period === WEEK)).toMatchObject({ load: 3, overload: true, available: -1 });
    expect(claire.late).toBe(2);
    expect(tab.unscheduled.map((x) => x.title)).toEqual(['Ancien', 'Sans date']);
    // La capacité du projet n'est pas appliquée dans la charge partagée (R-12) : 1 j disponible y reste vrai.
    expect(claireOf(await s.a.call('portfolio.workload', { period: 'week' }))!.current).toMatchObject({ capacity: 4, available: 1 });
  }, 60_000);

  it('panne : capacité partagée retirée → disponible non calculé, le retard reste dit ; mois : même retard, période du mois', async () => {
    const s = await seeded();
    await s.a.call('portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: null });
    const claire = claireOf(await s.a.call('portfolio.workload', { period: 'week' }))!;
    expect(claire.current).toEqual({ label: 'Semaine du 07/12/2026', load: 3, capacity: null, available: null });
    expect(claire.late).toBe(2);
    const month = claireOf(await s.a.call('portfolio.workload', { period: 'month' }))!;
    expect(month.current).toMatchObject({ label: 'décembre 2026', load: 3, capacity: null, available: null });
    expect(month.late).toBe(2);
  }, 60_000);

  it('la fin de l’élément en retard est remise à aujourd’hui : il quitte le retard et entre dans la semaine (surcharge 1 j)', async () => {
    const s = await seeded();
    const rev = (await s.a.call('items.get', { id: s.ancien.id })).rev;
    await s.a.call('items.update', { id: s.ancien.id, rev, fields: { echeance: TODAY } });
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    const claire = claireOf(shared)!;
    expect(claire).not.toHaveProperty('late');
    expect(claire.current).toMatchObject({ load: 5, capacity: 4, available: -1 });
    expect(shared.alerts.map((x) => x.resource)).toEqual(['Claire']);
  }, 60_000);
});

const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const object = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const BASE = [group('projects'), group('finance'), group('portfolio')];

describe('mandat-l4-1 — accès limité', () => {
  async function member(a: BackendApp, name: string, permissions: AccessPermission[]) {
    const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  }

  it('compte qui ne lit que « Câblage » : ni titre, ni charge, ni total de l’élément en retard ; disponible calculé sur ce qu’il lit', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [...BASE, object(s.cablage.id)]);
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    const claire = claireOf(shared)!;
    expect(claire).not.toHaveProperty('late');
    expect(claire.unscheduled).toBe(0);
    expect(claire.current).toEqual({ label: 'Semaine du 07/12/2026', load: 3, capacity: 4, available: 1 });
    const text = JSON.stringify(shared);
    for (const hidden of ['Ancien', 'Sans date', s.ancien.id, s.sansDate.id]) expect(text, hidden).not.toContain(hidden);
    expect(text).not.toContain('"late"');
  }, 60_000);

  it('compte qui ne lit que « Ancien » : le retard (2 j) est dit, la charge de « Câblage » n’entre pas dans la semaine courante', async () => {
    const s = await seeded();
    await member(s.a, 'Basile Partiel', [...BASE, object(s.ancien.id)]);
    const shared = await s.a.call('portfolio.workload', { period: 'week' });
    const claire = claireOf(shared)!;
    expect(claire.late).toBe(2);
    expect(claire.current).toMatchObject({ load: 0, capacity: 4, available: 4 });
    const text = JSON.stringify(shared);
    for (const hidden of ['Câblage', 'Sans date', s.cablage.id]) expect(text, hidden).not.toContain(hidden);
  }, 60_000);
});
