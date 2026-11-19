/**
 * BAO-21, étape 2 (UC-16, UC-37, UC-42) : « Pour vous » sur l'API réelle d'un poste. (1) Lectures sans trace : un compte qui ne lit
 * qu'une carte d'un projet est mentionné sur une autre carte : aucune ligne pour elle, aucun refus au Journal ; la lecture suit
 * l'aperçu des droits, comme le chargeur de l'écran. (2) Poste seul : tous les gestes sont ceux de la personne (acteur du poste,
 * `profile.get`) : « Pour vous » est vide par construction ; la marque « vu » y est celle du poste (« local »).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { computeForYou, type ActivityResult } from '../../src/core/activity';
import type { ActivityPerson } from '../../src/core/activity';
import type { AccessStatus } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

/**
 * Personnes de l'écran, même règle que `peopleFrom` (`src/renderer/components/people-context.tsx`, couche interface que le projet
 * TypeScript des essais d'intégration n'importe pas) : comptes actifs de l'équipe, ou le nom du profil hors équipe.
 */
const peopleFrom = (access: AccessStatus, profileName: string): ActivityPerson[] =>
  access.team ? access.selectableAccounts.filter((a) => a.name.trim() !== '').map((a) => ({ name: a.name, accountId: a.id })) : profileName.trim() ? [{ name: profileName.trim(), accountId: null }] : [];

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const denials = (x: BackendApp) => Number(q<{ n: number }>(x, `SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)[0]!.n);

/** Le chargeur de l'écran, sans écran : droits lus d'abord (`access.myPermissions`), `history.list` seulement s'il est accordé. */
async function forYou(x: BackendApp): Promise<{ result: ActivityResult; skipped: number; read: number }> {
  const access = await x.call('access.status');
  const profile = await x.call('profile.get');
  const accountId = access.team ? (access.currentAccount?.id ?? null) : null;
  const name = access.team ? (access.currentAccount?.name ?? '') : profile.name;
  const can = async (projectId: string | null, m: string) => {
    const perms = await x.call('access.myPermissions', projectId ? { projectId } : {});
    return perms.capabilities.some((c) => c.method === m && (c.decision === 'always' || c.decision === 'granted'));
  };
  const list = (await can(null, 'projects.list')) ? await x.call('projects.list', { status: ['active'] }) : [];
  const inputs = [];
  let skipped = 0;
  for (const p of list) {
    if (!(await can(p.id, 'projects.get')) || !(await can(p.id, 'history.list'))) {
      skipped++;
      continue;
    }
    const detail = await x.call('projects.get', { id: p.id });
    inputs.push({ id: p.id, name: p.name, definition: detail.method.definition, events: await x.call('history.list', { projectId: p.id, kinds: ['item', 'comment'], limit: 200 }) });
  }
  return { result: computeForYou(inputs, { team: access.team, accountId, actorId: access.team ? accountId : profile.id, name }, peopleFrom(access, profile.name)), skipped, read: inputs.length };
}

describe('lectures sans trace', () => {
  it('compte qui ne lit qu’une carte, mentionné sur une autre : aucune ligne pour elle, aucun refus au Journal', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const paul = (await app.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const visible = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte lue' });
    const hidden = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte non lue', fields: { responsable: 'Lucie' } });
    const lucie = await app.call('access.createAccount', { name: 'Lucie' });
    const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
    const role = await app.call('access.createRole', { name: 'Lecture d’une carte', permissions: [readObject(visible.id), { grant: { kind: 'capability', method: 'projects.list' }, scope: WS }] });
    await app.call('access.assign', { accountId: lucie.id, roleId: role.id, scope: WS });
    await app.call('comment.add', { itemId: hidden.id, text: '@Lucie regarde celle-ci' });
    await app.call('comment.add', { itemId: visible.id, text: '@Lucie et celle-là' });

    await app.call('access.selectAccount', { accountId: lucie.id });
    const before = denials(app);
    const { result, skipped, read } = await forYou(app);
    expect(denials(app)).toBe(before);
    expect(result.lines.some((l) => l.itemId === hidden.id)).toBe(false);
    // L'aperçu des droits n'accorde pas `history.list` sur le projet entier à un compte qui ne lit qu'une carte : le projet est sauté
    // (l'écran le dit), jamais lu ni refusé. Limite écrite : ce compte ne reçoit pas « Pour vous » pour ce projet.
    expect([read, skipped]).toEqual([0, 1]);
    expect(result.lines).toEqual([]);

    await app.call('access.selectAccount', { accountId: paul.id });
    expect((await forYou(app)).result.lines).toEqual([]);
  });
});

describe('poste seul', () => {
  it('tous les gestes sont ceux de la personne : « Pour vous » vide par construction ; marque du poste', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const profile = await app.call('profile.get');
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte', fields: { responsable: profile.name } });
    await app.call('comment.add', { itemId: card.id, text: `@${profile.name} note pour moi` });
    // L'historique garde l'acteur du poste (identifiant du profil) : c'est lui que « Pour vous » reconnaît comme « moi ».
    const events = await app.call('history.list', { projectId: project.id, kinds: ['item', 'comment'] });
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.actorId === profile.id)).toBe(true);
    const { result, skipped } = await forYou(app);
    expect(skipped).toBe(0);
    expect(result).toEqual({ lines: [], mentionsUnread: false });
    // Sans l'exclusion de ses propres gestes, la même lecture ferait deux lignes (la preuve n'est pas vide par accident).
    const other = computeForYou([{ id: project.id, name: 'Alpha', definition: (await app.call('projects.get', { id: project.id })).method.definition, events }], { team: false, accountId: null, actorId: 'un-autre-poste', name: profile.name }, [{ name: profile.name, accountId: null }]);
    expect(other.lines.map((l) => l.kind)).toEqual(['mention', 'assigned']);

    expect(await app.call('activity.seen')).toEqual({ available: true, seq: null });
    expect(await app.call('activity.markSeen', { seq: 7 })).toEqual({ available: true, seq: 7 });
    expect(q(app, 'SELECT account_key, seq FROM activity_seen')).toEqual([{ account_key: 'local', seq: 7 }]);
  });

  it('équipe sans compte choisi : marque non disponible, écriture refusée', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('access.enableTeam', { confirm: true, accountName: 'Paul' });
    await app.call('access.leaveAccount');
    expect(await app.call('activity.seen')).toEqual({ available: false, seq: null });
    await expect(app.call('activity.markSeen', { seq: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(q(app, 'SELECT * FROM activity_seen')).toEqual([]);
  });
});
