/**
 * Intégration de SM-08 (D-157) — constats confirmés par la relecture adverse du groupe (deux sceptiques par constat) :
 * (a) « Utilisée par » d'une contribution d'extension était recompté deux fois (appel imbriqué `methods.list` déjà filtré),
 *     d'où un nombre faux qui laissait déduire les projets non lus ;
 * (b) `projects.get` et `studio.importPack` rendaient le nombre du noyau, compté sur tous les projets ;
 * (c) le texte gardé avec une décision de jalon était remplacé par « Vérification incomplète » pour un compte qui lit
 *     tout le projet de la décision (critère (4) : textes inchangés pour qui lit tout).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PhaseOverview } from '../../src/core/contracts/entities';
import { EXT_METHOD_KEY, buildExtension } from '../fixtures/extensions/builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'admin' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

/** Compte qui lit les projets donnés (et eux seuls), plus des droits d'espace ; choisi sur le poste à la fin. */
async function reader(app: BackendApp, ownerId: string, name: string, projectIds: string[], perProject: AccessPermission[], onWorkspace: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const projectRole = await app.call('access.createRole', { name: `Projets de ${name}`, permissions: perProject });
  for (const projectId of projectIds) await app.call('access.assign', { accountId: acc.id, roleId: projectRole.id, scope: { kind: 'project', projectId } });
  if (onWorkspace.length) {
    const wsRole = await app.call('access.createRole', { name: `Espace de ${name}`, permissions: onWorkspace });
    await app.call('access.assign', { accountId: acc.id, roleId: wsRole.id, scope: WS });
  }
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

describe('intégration de SM-08 : « Utilisée par » identique partout', () => {
  it('methods.list, methods.get, projects.get, extensions.get et studio.importPack rendent le même nombre de projets lus', async () => {
    const app = await workspace();
    const ext = buildExtension(join(env.root, 'ext.posext'));
    const inspection = await app.call('extensions.inspect', { path: ext });
    const installed = await app.call('extensions.install', { path: ext, checksum: inspection.checksum });
    const projects = [];
    for (const name of ['Alpha', 'Bêta', 'Gamma', 'Delta']) projects.push(await app.call('projects.create', { name, methodKey: EXT_METHOD_KEY }));
    const version = (await app.call('methods.list', {})).find((m) => m.key === EXT_METHOD_KEY)!.version;
    const pack = join(env.root, 'pack.json');
    await app.call('studio.exportPack', { key: EXT_METHOD_KEY, version, path: pack });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await reader(app, owner.id, 'Trois', projects.slice(0, 3).map((p) => p.id), [group('projects')], [group('extensions'), group('templates'), group('studio'), group('studio', 'admin')]);

    const listed = (await app.call('methods.list', {})).find((m) => m.key === EXT_METHOD_KEY && m.version === version)!.projectCount;
    expect(listed).toBe(3);
    expect((await app.call('methods.get', { key: EXT_METHOD_KEY, version })).projectCount).toBe(3);
    expect((await app.call('projects.get', { id: projects[0]!.id })).method.projectCount).toBe(3);
    const extension = await app.call('extensions.get', { id: installed.extension.id });
    const counts = extension.contributions.flatMap((c) => (c.method ? [c.method.projectCount] : []));
    expect(counts).toEqual([3]);
    const preview = await app.call('studio.readPack', { path: pack });
    const imported = await app.call('studio.importPack', { path: pack, checksum: preview.checksum });
    expect(imported.created).toBe(false);
    expect(imported.record.projectCount).toBe(3);
    expect(JSON.stringify([extension, imported])).not.toContain(projects[3]!.id);
  }, 90_000);
});

describe('intégration de SM-08 : texte d’une décision de jalon pour qui lit tout le projet', () => {
  it('un lecteur de tout le projet (rôle sur ce projet) garde le texte enregistré ; un lecteur partiel reçoit la phrase', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Livrable A' });
    const b = await app.call('items.create', { projectId: p.id, typeKey: 'livrable', title: 'Livrable B' });
    for (const it of [a, b]) {
      for (const state of ['en_redaction', 'a_valider', 'valide']) await app.call('items.transition', { id: it.id, rev: (await app.call('items.get', { id: it.id })).rev, to: state });
    }
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const rev = (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('phases.decide', { projectId: p.id, rev, phaseKey: 'cadrage', kind: 'approved', comment: 'Validation' });
    const recorded = ((await app.call('phases.overview', { projectId: p.id })) as PhaseOverview).decisions[0]!.checks.map((c) => c.detail);
    expect(recorded).toEqual(['2 élément(s) pour 1 attendu(s).', '2 sur 2 conforme(s).']);
    await reader(app, owner.id, 'Chef', [p.id], [{ grant: READ, scope: WS }], []);
    const seen = ((await app.call('phases.overview', { projectId: p.id })) as PhaseOverview).decisions[0]!.checks.map((c) => c.detail);
    expect(seen).toEqual(recorded);
  }, 90_000);
});
