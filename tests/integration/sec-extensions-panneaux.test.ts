/**
 * Chantier `sec-fuites-modules`, correctif B (UC-38, UC-36) : un panneau d'extension ne désigne pas, par un bloc `link`,
 * un objet que le compte du panneau ne lit pas — ni au rendu (`ui.render`, courtier), ni à la lecture
 * (`extensions.panels`, revalidation). Repris du second cas de la sonde `extensions.panels`.
 *
 * Choix de conception : lien vers un objet illisible ≡ lien vers un objet absent (même réponse unique à l'extension,
 * même trace au journal) ; description déjà publiée devenue illisible → écartée comme un lien vers un objet supprimé
 * (M3-N-7). Mode individuel et propriétaire en mode équipe : panneau inchangé.
 *
 * L'hôte est le DOUBLE DE TEST `FakeHost` (aucune isolation).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'exemple.lecture';
const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
type Reply = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
type Grant = { permission: string; scope: AccessScope };
/** Bob : lit le projet (fiche, panneaux), agit sur un panneau, lit les seules actions. */
const BOB = [group('projects'), group('extensions', 'write'), readType('action')];

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
  const host = new FakeHost();
  registerExtensionHost(app, host);
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const lue = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action lue' });
  const cachee = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision SECRET-PANEL' });
  const grants: Grant[] = [
    { permission: 'ui.panel', scope: WS },
    { permission: 'data.read', scope: WS },
  ];
  const path = buildCodeExtension(join(env.root, 'panneau.posext'), 'return 1;', { permissions: ['ui.panel', 'data.read'] });
  const i = await app.call('extensions.inspect', { path });
  expect(i.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants });
  return { app, host, alpha, lue, cachee };
}

/** Compte créé par le propriétaire, un rôle par liste de permissions (tout l'espace), puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, ...roles: AccessPermission[][]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const assignments: string[] = [];
  for (const [n, permissions] of roles.entries()) {
    const role = await app.call('access.createRole', { name: `Rôle ${n} de ${name}`, permissions });
    assignments.push((await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS })).id);
  }
  await app.call('access.selectAccount', { accountId: acc.id });
  return { acc, assignments };
}

const panelOf = async (app: BackendApp, projectId: string) => (await app.call('extensions.panels', { placement: 'project', projectId }))[0]!;

describe('B extensions.panels : lien vers un objet que le compte ne lit pas', () => {
  it('lien posé par l’extension vers un objet non lu : ni rendu à l’exécution, ni rendu par extensions.panels', async () => {
    const s = await setup();
    // État porté par l'extension d'une exécution à l'autre (dans l'hôte réel : relais réseau, fichier choisi, ou
    // identifiant écrit dans le code) — ici, une variable du programme de test.
    let known: string | null = null;
    s.host.program = async (ctx) => {
      if (!known) {
        const r = (await ctx.call('items.list', { projectId: s.alpha.id, typeKeys: ['decision'] })) as Reply;
        if (r.ok) known = (r.data as { id: string }[])[0]?.id ?? null;
      }
      await ctx.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }, ...(known ? [{ kind: 'link', itemId: known }] : [])] });
      return null;
    };
    await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.alpha.id });
    expect(known).toBe(s.cachee.id);

    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Bob', BOB);
    await expect(s.app.call('items.get', { id: s.cachee.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const done = await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.alpha.id });
    const seen = await s.app.call('extensions.panels', { placement: 'project', projectId: s.alpha.id });
    expect(leaks({ seen, panel: done.panel }, [s.cachee.id]), JSON.stringify(seen)).toEqual([]);
  });

  it('réponse à l’extension et trace : identiques pour un objet non lu et pour un objet absent', async () => {
    const s = await setup();
    const replies: Reply[] = [];
    s.host.program = async (ctx) => {
      replies.push((await ctx.call('ui.render', { blocks: [{ kind: 'link', itemId: s.cachee.id }] })) as Reply);
      replies.push((await ctx.call('ui.render', { blocks: [{ kind: 'link', itemId: 'absent' }] })) as Reply);
      return null;
    };
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(s.app, owner.id, 'Bob', BOB);
    const done = await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.alpha.id });
    expect(done.run.outcome).toBe('completed');
    expect(replies).toHaveLength(2);
    expect(replies[0]!.ok).toBe(false);
    expect(replies[0]).toEqual(replies[1]);
    expect(done.panel?.description ?? null).toBeNull();
    // Trace (lue par le propriétaire) : même message pour les deux refus.
    await s.app.call('access.selectAccount', { accountId: owner.id });
    const calls = (await s.app.call('extensions.activity', { id: ID })).calls.filter((c) => c.capability === 'ui.render');
    expect(calls).toHaveLength(2);
    expect(calls.map((c) => [c.allowed, c.code, c.target, c.message])).toEqual([0, 1].map(() => [calls[0]!.allowed, calls[0]!.code, calls[0]!.target, calls[0]!.message]));
    expect(leaks(calls, [s.cachee.id])).toEqual([]);
  });

  it('description publiée puis objet devenu illisible (rôle retiré) : écartée, « n’est plus valable »', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      await ctx.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'link', itemId: s.cachee.id }] });
      return null;
    };
    const owner = (await s.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const bob = await member(s.app, owner.id, 'Bob', BOB, [readType('decision')]);
    expect((await s.app.call('items.get', { id: s.cachee.id })).title).toBe('Décision SECRET-PANEL');
    const done = await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.alpha.id });
    expect(done.panel?.description).toEqual({ blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'link', itemId: s.cachee.id }] });
    // Le propriétaire retire à Bob la lecture des décisions (sans lire lui-même les panneaux).
    await s.app.call('access.selectAccount', { accountId: owner.id });
    await s.app.call('access.unassign', { id: bob.assignments[1]! });
    await s.app.call('access.selectAccount', { accountId: bob.acc.id });
    await expect(s.app.call('items.get', { id: s.cachee.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await panelOf(s.app, s.alpha.id);
    expect(leaks(seen, [s.cachee.id])).toEqual([]);
    expect(seen.description).toBeNull();
    expect(seen.lastIssue?.message).toMatch(/n’est plus valable/);
  });

  it('non-régression : mode individuel et propriétaire en mode équipe, panneau avec lien rendu à l’identique', async () => {
    const s = await setup();
    s.host.program = async (ctx) => {
      const r = (await ctx.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'link', itemId: s.cachee.id }, { kind: 'link', itemId: s.lue.id }] })) as Reply;
      expect(r.ok).toBe(true);
      return null;
    };
    const expected = { blocks: [{ kind: 'heading', text: 'Suivi' }, { kind: 'link', itemId: s.cachee.id }, { kind: 'link', itemId: s.lue.id }] };
    await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.alpha.id });
    const individual = await panelOf(s.app, s.alpha.id);
    expect(individual.description).toEqual(expected);
    expect(individual.lastIssue).toBeNull();
    await s.app.call('access.enableTeam', { confirm: true });
    const done = await s.app.call('extensions.panelAction', { id: ID, placement: 'project', projectId: s.alpha.id });
    expect(done.panel?.description).toEqual(expected);
    const team = await panelOf(s.app, s.alpha.id);
    expect({ ...team, instanceId: null, publishedAt: null }).toEqual({ ...individual, instanceId: null, publishedAt: null });
  });
});
