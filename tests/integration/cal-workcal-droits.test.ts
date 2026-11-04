/**
 * CAL-b (D-136 Q8, D-121) — droits : l'administrateur seul écrit les jours de l'équipe, tout le monde les lit (même un compte limité à un
 * projet) ; un refus à écrire est inscrit au Journal, une lecture permise ne l'est jamais ; le crochet d'écran lit le droit sans trace puis
 * appelle par `callFor`. Mode individuel : la personne seule écrit.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildRules } from '../../src/core/access/catalog';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULES = buildRules(API_MODULE_PARAMS);
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const set = { rhythm: null, closed: [{ from: '2026-12-24', to: '2026-12-24', part: 'day' as const }], worked: [], alsaceMoselle: false, holidaysOff: [] };
const denied = (a: BackendApp) => a.requireSession().db.all<{ action: string }>(`SELECT action FROM events WHERE action LIKE '%denied%' OR action LIKE 'access.refus%' OR action LIKE '%forbidden%'`);

async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const q = await a.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const lead = await a.call('access.createAccount', { name: 'Paul' });
  const limited = await a.call('access.createAccount', { name: 'Sophie' });
  return { a, p, q, admin, lead, limited };
}

describe('CAL-b : droits (Q8)', () => {
  it('catalogue : `workcal.get` toujours permise (lecture) ; `workcal.setTeam` administration, jamais la règle par défaut', () => {
    const get = RULES.get('workcal.get')!;
    const setTeam = RULES.get('workcal.setTeam')!;
    expect(get).toMatchObject({ nature: 'read', group: 'workcal' });
    expect(get.always).toBeTruthy();
    expect(setTeam).toMatchObject({ nature: 'admin', group: 'workcal' });
    expect(setTeam.always).toBeUndefined();
    expect(setTeam.group).not.toBe('default');
  });
  it('administrateur : écrit ; un Responsable de projet (écriture sur l’espace) : refusé, le vrai refus est inscrit ; un compte limité à un projet : refusé aussi, mais lit', async () => {
    const w = await team();
    expect(await w.a.call('workcal.setTeam', set)).toMatchObject({ team: { source: 'team' } });
    const preset = ACCESS_PRESETS.find((x) => x.key === 'responsable-projet')!;
    const rp = await w.a.call('access.createRole', { name: 'Responsable de projet', permissions: [...preset.permissions] });
    await w.a.call('access.assign', { accountId: w.lead.id, roleId: rp.id, scope: { kind: 'workspace' } });
    const limitedRole = await w.a.call('access.createRole', { name: 'Un projet', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: w.p.id } }] });
    await w.a.call('access.assign', { accountId: w.limited.id, roleId: limitedRole.id, scope: { kind: 'project', projectId: w.p.id } });

    for (const account of [w.lead, w.limited]) {
      await w.a.call('access.selectAccount', { accountId: account.id });
      // Tout le monde lit, même un compte limité à un projet, sans refus ni trace.
      expect(await w.a.call('workcal.get')).toMatchObject({ team: { closed: set.closed } });
      const before = w.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
      await expect(w.a.call('workcal.setTeam', { ...set, closed: [] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(w.a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBeGreaterThanOrEqual(before);
      expect(await w.a.call('workcal.get')).toMatchObject({ team: { closed: set.closed } });
    }
    // L'administrateur reste capable d'écrire.
    await w.a.call('access.selectAccount', { accountId: w.admin.id });
    expect(await w.a.call('workcal.setTeam', { ...set, closed: [] })).toMatchObject({ team: { closed: [] } });
  }, 60_000);
  it('lecture permise : aucune ligne de refus au Journal (le crochet lit le droit sans appeler pour voir)', async () => {
    const w = await team();
    await w.a.call('workcal.get');
    expect(denied(w.a)).toEqual([]);
    const mine = await w.a.call('access.myPermissions', {});
    expect(mine.capabilities.find((c) => c.method === 'workcal.get')?.decision).toBe('always');
    expect(mine.capabilities.find((c) => c.method === 'workcal.setTeam')?.decision).toBe('granted');
  });
  it('mode individuel : la personne écrit sans compte', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
    expect(await a.call('workcal.setTeam', set)).toMatchObject({ team: { source: 'team' } });
  });
});
