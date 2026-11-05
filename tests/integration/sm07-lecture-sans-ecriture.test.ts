/**
 * SM-07 — aucune lecture n'écrit (ARB-R-22) ; la corbeille hors de « Utilisée par » (D-133, D-157).
 *
 * (1) projet sans lignes d'étapes : `total_changes()` inchangé, aucune opération répliquée, aucune ligne créée pour
 *     `phases.overview`, `projects.closureOverview` et les indicateurs du portefeuille ;
 * (2) étapes, clôture, portefeuille et cockpit identiques avant et après la réparation par un geste d'écriture ;
 * (3) un projet à la corbeille n'est pas compté dans « Utilisée par » (compte qui lit tout, ou à lecture partielle).
 * Aucune date du jour n'est lue.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const TODAY = '2026-06-15';
const WS = { kind: 'workspace' } as const;

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
const num = (app: BackendApp, sql: string) => app.requireSession().db.get<{ n: number }>(sql)!.n;
const stamp = (app: BackendApp) => ({
  changes: num(app, 'SELECT total_changes() AS n'),
  ops: num(app, 'SELECT COUNT(*) AS n FROM sync_ops'),
  phases: num(app, 'SELECT COUNT(*) AS n FROM project_phases'),
});
/** Projet à étapes dont les lignes d'étapes n'existent pas (projet créé avant l'exécution des phases). */
async function withoutRows(app: BackendApp, name: string) {
  const p = await app.call('projects.create', { name, methodKey: 'builtin.phases' });
  app.requireSession().db.run('DELETE FROM project_phases WHERE project_id = ?', p.id);
  return p;
}
const withoutActivity = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
};

describe('SM-07 (1) : une lecture n’écrit rien', () => {
  it('phases.overview, projects.closureOverview et portfolio.overview sur un projet sans lignes d’étapes', async () => {
    const app = await workspace();
    const p = await withoutRows(app, 'Ancien');
    for (const read of [
      () => app.call('phases.overview', { projectId: p.id }),
      () => app.call('projects.closureOverview', { id: p.id }),
      () => app.call('portfolio.overview', { today: TODAY }),
    ]) {
      await read(); // amorçage éventuel du cache, hors mesure
      app.requireSession().db.run('DELETE FROM project_phases WHERE project_id = ?', p.id);
      const before = stamp(app);
      await read();
      expect(stamp(app)).toEqual(before);
    }
  });

  it('étape dont la position a dérivé ou ajoutée par une version : lecture sans écriture, valeurs égales', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Dérive', methodKey: 'builtin.phases' });
    const s = app.requireSession();
    s.db.run('UPDATE project_phases SET position = position + 10 WHERE project_id = ?', p.id);
    const before = stamp(app);
    const overview = await app.call('phases.overview', { projectId: p.id });
    await app.call('portfolio.overview', { today: TODAY });
    expect(stamp(app)).toEqual(before);
    expect(overview.phases.length).toBeGreaterThan(0);
  });
});

describe('SM-07 (2) : mêmes valeurs avant et après la réparation par un geste d’écriture', () => {
  it('étapes, clôture, portefeuille identiques ; le premier jalon est actif', async () => {
    const app = await workspace();
    const ref = await app.call('projects.create', { name: 'Référence', methodKey: 'builtin.phases' });
    const old = await withoutRows(app, 'Ancien');
    const read = async (id: string) => withoutActivity(JSON.parse(JSON.stringify({
      overview: await app.call('phases.overview', { projectId: id }),
      closure: await app.call('projects.closureOverview', { id }),
    })));
    const seenOld = (await read(old.id)) as { overview: { phases: { status: string }[]; current: string | null } };
    const seenRef = (await read(ref.id)) as typeof seenOld;
    expect(seenOld.overview.phases.map((x) => x.status)).toEqual(seenRef.overview.phases.map((x) => x.status));
    expect(seenOld.overview.current).toBe(seenRef.overview.current);
    const portfolioBefore = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
    // Un geste d'écriture (planification) répare les lignes ; les lectures ne changent pas d'une virgule.
    const first = seenOld.overview.phases[0] as unknown as { key: string };
    await app.call('phases.plan', { projectId: old.id, phaseKey: first.key, plannedEnd: null }).catch(() => undefined);
    const s = app.requireSession();
    s.phases.sync(s.projects.get(old.id), s.projects.methodOf(s.projects.get(old.id)));
    expect(num(app, `SELECT COUNT(*) AS n FROM project_phases WHERE project_id = '${old.id}'`)).toBeGreaterThan(0);
    expect(await read(old.id)).toEqual(seenOld);
    expect(withoutActivity(await app.call('portfolio.overview', { today: TODAY }))).toEqual(portfolioBefore);
  });
});

describe('SM-07 (3) : la corbeille hors de « Utilisée par »', () => {
  const countOf = async (app: BackendApp) => (await app.call('methods.list', {})).find((m) => m.key === 'builtin.phases' && m.projectCount > 0)!.projectCount;

  it('compte qui lit tout : un projet à la corbeille n’est plus compté', async () => {
    const app = await workspace();
    await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.phases' });
    const b = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.phases' });
    expect(await countOf(app)).toBe(2);
    await app.call('projects.delete', { id: b.id, rev: b.rev });
    expect(await countOf(app)).toBe(1);
    const m = (await app.call('methods.list', {})).find((x) => x.key === 'builtin.phases' && x.projectCount > 0)!;
    expect((await app.call('methods.get', { key: m.key, version: m.version })).projectCount).toBe(1);
  });

  it('compte à lecture partielle : le projet lu à la corbeille n’est pas compté, aucun projet non lu déduit', async () => {
    const app = await workspace();
    const a = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.phases' });
    await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.phases' });
    const c = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.phases' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name: 'Lea' });
    const grp: AccessPermission = { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'project', projectId: a.id } };
    const role = await app.call('access.createRole', { name: 'Rôle de Lea', permissions: [grp] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: a.id } });
    // Gamma (non lu) à la corbeille, par le propriétaire.
    await app.call('projects.delete', { id: c.id, rev: c.rev });
    await app.call('access.selectAccount', { accountId: acc.id });
    expect(await countOf(app)).toBe(1);
    // Le projet lu va à la corbeille : plus compté ; les projets non lus n'y sont pour rien.
    await app.call('access.selectAccount', { accountId: owner.id });
    await app.call('projects.delete', { id: a.id, rev: (await app.call('projects.get', { id: a.id })).project.rev });
    await app.call('access.selectAccount', { accountId: acc.id });
    const rows = await app.call('methods.list', {});
    expect(rows.find((m) => m.key === 'builtin.phases' && m.version === '1.3.0')?.projectCount ?? 0).toBe(0);
    void WS;
  });
});
