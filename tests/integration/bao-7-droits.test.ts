/**
 * BAO-7, étape 1, résultats 2 bis et 3 (UC-15) : droits des points d'avancement en mode équipe, sur une application réelle.
 * - Écriture : sans droit de modifier le projet, ni création, ni modification, ni suppression ; la lecture suit la lecture
 *   du projet ; un compte sans lecture du projet ne lit aucun point.
 * - Essai deux comptes : un élément que Camille (A) lit mais que Bob (B, lecture limitée au type « action ») ne lit pas
 *   n'apparaît pas dans le point lu par B, alors qu'il est dans le cliché pris pour A.
 * - Aucune lecture « pour voir » : les lectures de B n'inscrivent aucun refus (`access.denied`) au Journal.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action visible' });
  const decision = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision confidentielle' });
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], projectId = alpha.id) => {
    await app.call('access.selectAccount', { accountId: camille.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId } });
    return acc;
  };
  const scope = { kind: 'project', projectId: alpha.id } as const;
  const bob = await member('Bob', [
    { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } },
  ]);
  const ann = await member('Ann', [{ grant: { kind: 'nature', nature: 'read' }, scope }]);
  const lou = await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: beta.id } }], beta.id);
  await app.call('access.selectAccount', { accountId: camille.id });
  const report = await app.call('report.create', { projectId: alpha.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  const as = async (acc: { id: string }) => app.call('access.selectAccount', { accountId: acc.id });
  const denials = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
  return { app, alpha, beta, action, decision, camille, bob, ann, lou, report, as, denials };
}

describe('BAO-7 — droits des points d’avancement', () => {
  it('deux comptes : l’élément que B ne lit pas est absent du point lu par B ; présent pour A', async () => {
    const w = await setup();
    expect(w.report.snapshot.map((s) => s.id).sort()).toEqual([w.action.id, w.decision.id].sort());
    await w.as(w.bob);
    const before = w.denials();
    const seen = await w.app.call('report.get', { id: w.report.id });
    expect(seen.snapshot.map((s) => s.id)).toEqual([w.action.id]);
    expect(JSON.stringify(seen)).not.toContain('Décision confidentielle');
    expect((await w.app.call('report.list', { projectId: w.alpha.id })).map((r) => r.id)).toEqual([w.report.id]);
    expect((await w.app.call('report.latest', { projectId: w.alpha.id }))?.report.weather).toBe('watch');
    expect(w.denials()).toBe(before);
    await w.as(w.camille);
    expect((await w.app.call('report.get', { id: w.report.id })).snapshot).toHaveLength(2);
  });

  it('sans droit de modifier le projet : ni création, ni modification, ni suppression ; la lecture reste permise', async () => {
    const w = await setup();
    await w.as(w.ann);
    expect((await w.app.call('report.get', { id: w.report.id })).snapshot).toHaveLength(2);
    await expect(w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-20', weather: 'good', weatherNote: '' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.update', { id: w.report.id, weather: 'good', weatherNote: '', rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.remove', { id: w.report.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.camille);
    const after = await w.app.call('report.get', { id: w.report.id });
    expect(after).toMatchObject({ weather: 'watch', weatherNote: 'Comité jeudi', rev: 1 });
    expect(await w.app.call('report.list', { projectId: w.alpha.id })).toHaveLength(1);
  });

  it('sans lecture du projet : aucun point lu (liste, point, météo)', async () => {
    const w = await setup();
    await w.as(w.lou);
    await expect(w.app.call('report.list', { projectId: w.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.get', { id: w.report.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.latest', { projectId: w.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await w.app.call('report.list', { projectId: w.beta.id })).toEqual([]);
  });

  it('relecture indépendante : la référence et les totaux du budget du point ne sont rendus qu’au lecteur qui les lit', async () => {
    const w = await setup();
    await w.app.call('baselines.capture', { projectId: w.alpha.id, label: 'Initiale' });
    const r = await w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-20', weather: 'good', weatherNote: '' });
    expect(r.baselineId).not.toBeNull();
    expect((await w.app.call('report.get', { id: r.id })).baselineId).toBe(r.baselineId);
    // Bob lit le projet (groupe « Projets ») mais ni les références ni le budget.
    await w.as(w.bob);
    const seen = await w.app.call('report.get', { id: r.id });
    expect(seen.baselineId).toBeNull();
    expect(seen.budget).toBeNull();
  });
});
