/**
 * BAO-21, étape 2 (UC-16, UC-37, UC-42) : « Pour vous » sur deux postes et un point réels (forme de `d2b-commentaires-deux-postes`).
 * Postes : A (Paul), N (Lucie), point réel. Le calcul est celui de l'écran (`core/activity`) appliqué, comme le chargeur
 * (`features/reminders/activity-data.ts`), au seul résultat de `history.list` lu projet par projet quand le droit est acquis (aperçu
 * des droits d'abord : aucun appel refusé). Personnes : `peopleFrom(access.status, profile.get)`, comme l'écran.
 *
 * Preuves : Paul mentionne Lucie et lui assigne une action ; après synchronisation, « Pour vous » de Lucie montre les deux lignes,
 * celui de Paul aucune ; une mention sur une carte d'un projet que Lucie ne lit pas : aucune ligne, aucun refus au Journal ; la marque
 * « vu » est propre au poste et au compte (ni répliquée, ni captée, aucun événement) ; mention retirée par modification et commentaire
 * supprimé : plus de ligne après synchronisation.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { computeForYou, unseenCount, type ActivityResult } from '../../src/core/activity';
import type { ActivityPerson } from '../../src/core/activity';
import type { AccessStatus } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

/**
 * Personnes de l'écran, même règle que `peopleFrom` (`src/renderer/components/people-context.tsx`, couche interface que le projet
 * TypeScript des essais d'intégration n'importe pas) : comptes actifs de l'équipe, ou le nom du profil hors équipe.
 */
const peopleFrom = (access: AccessStatus, profileName: string): ActivityPerson[] =>
  access.team ? access.selectableAccounts.filter((a) => a.name.trim() !== '').map((a) => ({ name: a.name, accountId: a.id })) : profileName.trim() ? [{ name: profileName.trim(), accountId: null }] : [];

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: BACKEND_MODULES });
}
const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const denials = (x: BackendApp) => Number(q<{ n: number }>(x, `SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'`)[0]!.n);

/** Le chargeur de l'écran, sans écran : droits lus d'abord, `history.list` seulement quand il est accordé. */
async function forYou(x: BackendApp): Promise<{ result: ActivityResult; skipped: number; read: string[] }> {
  const access = await x.call('access.status');
  const profile = await x.call('profile.get');
  const people = peopleFrom(access, profile.name);
  const accountId = access.team ? (access.currentAccount?.id ?? null) : null;
  const name = access.team ? (access.currentAccount?.name ?? '') : profile.name;
  const list = await x.call('projects.list', { status: ['active'] });
  const inputs = [];
  let skipped = 0;
  for (const p of list) {
    const perms = await x.call('access.myPermissions', { projectId: p.id });
    const granted = (m: string) => perms.capabilities.some((c) => c.method === m && (c.decision === 'always' || c.decision === 'granted'));
    if (!granted('projects.get') || !granted('history.list')) {
      skipped++;
      continue;
    }
    const detail = await x.call('projects.get', { id: p.id });
    const events = await x.call('history.list', { projectId: p.id, kinds: ['item', 'comment'], limit: 200 });
    inputs.push({ id: p.id, name: p.name, definition: detail.method.definition, events });
  }
  const me = { team: access.team, accountId, actorId: access.team ? accountId : profile.id, name };
  return { result: computeForYou(inputs, me, people), skipped, read: inputs.map((i) => i.name) };
}

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const paul = (await a.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
  const lucie = await a.call('access.createAccount', { name: 'Lucie' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const paulToken = (await a.call('sync.issueAccountToken', { accountId: paul.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: paulToken });
  await a.call('sync.register');
  const lucieToken = (await a.call('sync.issueAccountToken', { accountId: lucie.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token: lucieToken, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: lucie.id });
  const shared = await a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
  const hidden = await a.call('projects.create', { name: 'Projet de Paul', methodKey: 'builtin.simple' });
  await a.call('access.shareProject', { projectId: shared.id, accountId: lucie.id, level: 'write' });
  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  };
  const settle = async () => {
    for (let i = 0; i < 3; i++) for (const x of [a, n]) await sync(x);
  };
  await settle();
  return { a, n, p, paul, lucie, shared, hidden, settle };
}

describe('« Pour vous » à deux comptes, deux postes', () => {
  it('Paul mentionne Lucie et lui assigne une action : deux lignes chez Lucie, aucune chez Paul ; rien d’un projet qu’elle ne lit pas', async () => {
    const w = await world();
    const action = await w.a.call('items.create', { projectId: w.shared.id, typeKey: 'action', title: 'Relire le cahier', fields: { responsable: 'Lucie' } });
    const other = await w.a.call('items.create', { projectId: w.shared.id, typeKey: 'action', title: 'Préparer la réunion' });
    await w.a.call('comment.add', { itemId: other.id, text: '@Lucie peux-tu regarder ?' });
    const secret = await w.a.call('items.create', { projectId: w.hidden.id, typeKey: 'action', title: 'Carte cachée', fields: { responsable: 'Lucie' } });
    await w.a.call('comment.add', { itemId: secret.id, text: '@Lucie (projet non partagé)' });
    await w.settle();

    const deniedBefore = denials(w.n);
    const lucie = await forYou(w.n);
    expect(lucie.read).toEqual(['Projet partagé']);
    expect(lucie.result.mentionsUnread).toBe(false);
    expect(lucie.result.lines.map((l) => [l.kind, l.title, l.by, l.projectName])).toEqual([
      ['mention', 'Préparer la réunion', 'Paul', 'Projet partagé'],
      ['assigned', 'Relire le cahier', 'Paul', 'Projet partagé'],
    ]);
    expect(lucie.result.lines.map((l) => l.itemId)).toEqual([other.id, action.id]);
    // Aucune ligne pour la carte que Lucie ne lit pas ; aucun refus inscrit au Journal par cette lecture.
    expect(lucie.result.lines.some((l) => l.itemId === secret.id)).toBe(false);
    expect(denials(w.n)).toBe(deniedBefore);
    // Le projet non partagé n'est même pas dans la liste lue par Lucie : aucune lecture de son historique n'est tentée.
    expect((await w.n.call('projects.list', { status: ['active'] })).some((p) => p.id === w.hidden.id)).toBe(false);
    expect(lucie.skipped).toBe(0);

    const paul = await forYou(w.a);
    expect(paul.result.lines).toEqual([]);
    expect(paul.read.sort()).toEqual(['Projet de Paul', 'Projet partagé']);
  });

  it('mention retirée par modification, commentaire supprimé : plus de ligne après synchronisation', async () => {
    const w = await world();
    const card = await w.a.call('items.create', { projectId: w.shared.id, typeKey: 'action', title: 'Carte' });
    const t1 = await w.a.call('comment.add', { itemId: card.id, text: '@Lucie un' });
    const t2 = await w.a.call('comment.add', { itemId: card.id, text: '@Lucie deux' });
    await w.settle();
    expect((await forYou(w.n)).result.lines).toHaveLength(2);
    await w.a.call('comment.edit', { id: t1.comments[0]!.id, text: 'un' });
    await w.a.call('comment.remove', { id: t2.comments[1]!.id });
    await w.settle();
    expect((await forYou(w.n)).result.lines).toEqual([]);
  });

  it('commentaire de Paul sur une action dont Lucie est responsable : une ligne « commentaire »', async () => {
    const w = await world();
    const card = await w.n.call('items.create', { projectId: w.shared.id, typeKey: 'action', title: 'Ma carte', fields: { responsable: 'Lucie' } });
    await w.settle();
    await w.a.call('comment.add', { itemId: card.id, text: 'Où en est-on ?' });
    await w.settle();
    expect((await forYou(w.n)).result.lines.map((l) => [l.kind, l.itemId])).toEqual([['comment', card.id]]);
    // Lucie s'est désignée elle-même : aucune ligne d'assignation.
    expect((await forYou(w.n)).result.lines.some((l) => l.kind === 'assigned')).toBe(false);
  });

  it('marque « vu » : propre au poste et au compte, jamais répliquée ni captée, aucun événement', async () => {
    const w = await world();
    await w.a.call('items.create', { projectId: w.shared.id, typeKey: 'action', title: 'Pour Lucie', fields: { responsable: 'Lucie' } });
    await w.settle();
    const { result } = await forYou(w.n);
    expect(result.lines).toHaveLength(1);
    expect(await w.n.call('activity.seen')).toEqual({ available: true, seq: null });
    const eventsBefore = Number(q<{ n: number }>(w.n, 'SELECT COUNT(*) AS n FROM events')[0]!.n);
    const seq = result.lines[0]!.seq;
    expect(await w.n.call('activity.markSeen', { seq })).toEqual({ available: true, seq });
    expect(unseenCount(result.lines, seq)).toBe(0);
    // Une marque plus ancienne ne recule pas.
    expect(await w.n.call('activity.markSeen', { seq: 0 })).toEqual({ available: true, seq });
    expect(q(w.n, 'SELECT account_key, seq FROM activity_seen')).toEqual([{ account_key: w.lucie.id, seq }]);
    expect(Number(q<{ n: number }>(w.n, 'SELECT COUNT(*) AS n FROM events')[0]!.n)).toBe(eventsBefore);
    // Méthode non captée : inscrite « locale, déclarée » au journal du poste, jamais envoyée au point.
    const ops = q<{ state: string; reason: string }>(w.n, `SELECT state, reason FROM sync_ops WHERE method LIKE 'activity.%'`);
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.every((o) => o.state === 'local' && o.reason === 'declared')).toBe(true);
    await w.settle();
    expect(q(w.a, 'SELECT * FROM activity_seen')).toEqual([]);
    expect(q(w.p, 'SELECT * FROM activity_seen')).toEqual([]);
    expect(await w.a.call('activity.seen')).toEqual({ available: true, seq: null });
  });
});
