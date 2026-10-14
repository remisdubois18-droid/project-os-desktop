/**
 * Accusé des copies au tirage (revue du 2026-10-14, zone 2 M1) : une copie de réunion — et son retrait — n'est
 * tenue pour remise par le point qu'à l'accusé du poste (`copies-ack`). Sans accusé (sonde qui ignore le corps,
 * réponse perdue, poste interrompu avant application), tout est réémis : jamais de copie perdue ni de copie qui
 * reste sur un poste après le retrait du droit. Données fictives.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SYNC_CAP_COPIES_ACK, type PullResponseV2 } from '../../src/core/sync';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}

async function world() {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe fictive' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const louAuthority = { accountId: lou.id, accountName: 'Lou', active: true };
  const node = (await authority.register(louAuthority, {})).node;
  const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil fictif', date: '2026-10-10' });
  const part = await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: lou.id });
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  const pull = async (ack?: string) =>
    (await authority.pull(louAuthority, 0, { v2: true, node, caps: [SYNC_CAP_COPIES_ACK], ...(ack !== undefined ? { ack } : {}) })) as PullResponseV2;
  return { a, p, authority, url, lou, meeting, part, node, pull };
}

describe('accusé des copies (copies-ack)', () => {
  it('copie servie sans accusé (sonde, réponse perdue) : réémise, jamais tenue pour remise', async () => {
    const w = await world();
    const first = await w.pull();
    expect(first.copies.map((c) => [c.kind, c.id])).toEqual([['meeting', w.meeting.id]]);
    expect(typeof first.copiesBatch).toBe('string');
    // Réponse perdue : aucun accusé — la copie revient.
    const second = await w.pull();
    expect(second.copies.map((c) => [c.kind, c.id])).toEqual([['meeting', w.meeting.id]]);
    // Accusé d'un lot ancien (déjà remplacé) : sans effet, la copie revient encore.
    const third = await w.pull(first.copiesBatch);
    expect(third.copies).toHaveLength(1);
    // Accusé du dernier lot : remise notée, plus rien à servir, aucun lot.
    const fourth = await w.pull(third.copiesBatch);
    expect(fourth.copies).toEqual([]);
    expect(fourth.copiesBatch).toBeUndefined();
  });

  it('retrait perdu : réémis jusqu’à l’accusé — la copie ne reste jamais sur le poste après le retrait du droit', async () => {
    const w = await world();
    const served = await w.pull();
    expect((await w.pull(served.copiesBatch)).copies).toEqual([]);
    // Lou n'est plus invitée : un retrait est dû.
    await w.a.call('meetings.removeParticipant', { id: w.part.id });
    expect(await w.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const lost = await w.pull();
    expect(lost.copies).toEqual([{ kind: 'withdraw', copyKind: 'meeting', id: w.meeting.id, seq: expect.any(Number) }]);
    // Réponse perdue : le retrait est réémis.
    const again = await w.pull();
    expect(again.copies.map((c) => c.kind)).toEqual(['withdraw']);
    expect((await w.pull(again.copiesBatch)).copies).toEqual([]);
  });

  it('sans la capacité (poste ancien) : remise notée au service, comme avant', async () => {
    const w = await world();
    const louAuthority = { accountId: w.lou.id, accountName: 'Lou', active: true };
    const old = (await w.authority.pull(louAuthority, 0, { v2: true, node: w.node })) as PullResponseV2;
    expect(old.copies).toHaveLength(1);
    expect(old.copiesBatch).toBeUndefined();
    expect(((await w.authority.pull(louAuthority, 0, { v2: true, node: w.node })) as PullResponseV2).copies).toEqual([]);
  });

  it('chaîne réelle : le poste invité applique puis accuse dans la même synchronisation', async () => {
    const w = await world();
    const tokLou = await w.a.call('sync.issueAccountToken', { accountId: w.lou.id, bootstrapToken: BOOT });
    const b = app('Lou-poste');
    const joined = await b.call('sync.join', { url: w.url, profile: 'poste', token: tokLou.token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: w.lou.id });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect((await b.call('meetings.listInvited', {})).map((x) => x.meetingId)).toEqual([w.meeting.id]);
    // Remise notée au point (accusée dans la même synchronisation) : rien d'autre à servir à ce nœud.
    const memory = w.p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `meeting_copies:${joined.node}`);
    expect(Object.keys(JSON.parse(memory!.value).meetings)).toEqual([w.meeting.id]);
    expect(w.p.requireSession().db.get(`SELECT value FROM sync_state WHERE key = ?`, `copies_pending:${joined.node}`)).toBeUndefined();
  });
});
