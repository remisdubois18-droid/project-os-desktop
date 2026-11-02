/**
 * T7a, étape 2 (leçon L1) : compte à lecture partielle. Il ne lit ni texte de case, ni titre de liste, ni nombre de cases d'une
 * carte qu'il ne lit pas — ni par `checklist.counts`, ni par l'historique du projet, ni par le portefeuille — et ne peut ni lire,
 * ni écrire sur ses listes. `checklist.counts` sans droit sur le groupe est refusé ; sans lecture des cartes, il ne rend rien.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let ownerId: string;
const ids: Record<string, string> = {};
const WS = { kind: 'workspace' } as const;
const SECRET_CASE = 'CASE-CONFIDENTIELLE-7731';
const SECRET_LIST = 'LISTE-CONFIDENTIELLE-7731';

const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const readChecklist: AccessPermission = { grant: { kind: 'group', group: 'checklist', nature: 'read' }, scope: WS };
const readHistory: AccessPermission = { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS };

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  ids.open = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Carte lisible' })).id;
  ids.secret = (await app.call('items.create', { projectId, typeKey: 'action', title: 'Carte cachée' })).id;
  const l = (await app.call('checklist.addList', { itemId: ids.secret!, title: SECRET_LIST })).lists[0]!;
  await app.call('checklist.add', { itemId: ids.secret!, text: SECRET_CASE, listId: l.id });
  const c = await app.call('checklist.add', { itemId: ids.secret!, text: `${SECRET_CASE} bis`, listId: l.id });
  await app.call('checklist.toggle', { id: c.entries[0]!.id, done: true });
  await app.call('checklist.rename', { id: c.entries[0]!.id, text: `${SECRET_CASE} renommée` });
  await app.call('checklist.add', { itemId: ids.open!, text: 'Case visible' });
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

describe('T7a : lecture partielle (L1)', () => {
  it('compte qui lit une seule carte : counts ne rend que celle-là, ni identifiant ni nombre de l’autre', async () => {
    await member('Léa', [readObject(ids.open!), readChecklist]);
    const counts = await app.call('checklist.counts', { projectId });
    expect(Object.keys(counts.counts)).toEqual([ids.open]);
    expect(counts.counts[ids.open!]).toEqual({ done: 0, total: 1, nextDue: null, dues: [] });
    expect(JSON.stringify(counts)).not.toContain(ids.secret!);
  });

  it('compte qui lit le groupe des listes mais aucune carte : counts vide (aucun identifiant, aucun nombre)', async () => {
    await member('Max', [readChecklist]);
    expect((await app.call('checklist.counts', { projectId })).counts).toEqual({});
  });

  it('compte qui lit une carte sans droit sur les listes : ne lit, n’écrit ni ne compte sur la carte qu’il ne lit pas', async () => {
    await member('Éva', [readObject(ids.open!)]);
    await expect(app.call('checklist.list', { itemId: ids.secret! })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('checklist.addList', { itemId: ids.secret!, title: 'X' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('checklist.add', { itemId: ids.secret!, text: 'X' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('checklist.counts', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // L'écran lit ce droit sans trace avant de lire les repères : il le voit refusé, n'appelle donc pas `counts` et n'inscrit aucun refus.
    const mine = await app.call('access.myPermissions', { projectId });
    expect(mine.capabilities.find((c) => c.method === 'checklist.counts')?.decision).not.toMatch(/^(always|granted)$/);
  });

  it('compte qui lit les cartes sans droit sur le groupe des listes : counts refusé (aucun repère)', async () => {
    await member('Zoé', [readObject(ids.open!)]);
    await expect(app.call('checklist.counts', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('historique du projet : aucun texte de case, aucun titre de liste dans ce que lit le compte partiel, ni dans les résumés du projet', async () => {
    await member('Léa', [readObject(ids.open!), readChecklist, readHistory]);
    const lines = JSON.stringify(await app.call('history.list', { projectId, limit: 500 }));
    expect(lines).not.toContain(SECRET_CASE);
    expect(lines).not.toContain(SECRET_LIST);
    // Le propriétaire, lui, lit tout : les résumés eux-mêmes ne portent aucun texte (la carte est dite par sa référence).
    await app.call('access.selectAccount', { accountId: ownerId });
    const owner = (await app.call('history.list', { projectId, limit: 500 })).filter((e) => e.entityKind === 'checklist');
    expect(owner.length).toBeGreaterThan(5);
    for (const e of owner) {
      const summary = String((e.data as { summary?: string }).summary);
      expect(summary).not.toContain(SECRET_CASE);
      expect(summary).not.toContain(SECRET_LIST);
      expect(summary).not.toContain('Carte cachée');
    }
  });

  it('portefeuille : la dernière activité et la synthèse ne citent ni case ni liste', async () => {
    const dump = JSON.stringify([await app.call('portfolio.overview', { today: '2026-03-15' })]);
    expect(dump).not.toContain(SECRET_CASE);
    expect(dump).not.toContain(SECRET_LIST);
  });
});
