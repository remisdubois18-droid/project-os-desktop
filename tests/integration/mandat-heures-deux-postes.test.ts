/**
 * Mandat D-288, tranche heures, relance 1 (moment C) : le fuseau des heures voyage avec l'opération. Chaîne réelle « poste → point →
 * poste », en processus (forme de `mandat-jalons-suites-deux-postes.test.ts`) : le poste A (Europe/Paris) planifie une réunion à heures
 * puis la déplace ; le poste B, réglé sur America/New_York au moment du rejeu, écrit le même fuseau : tables répliquées identiques.
 * Deux postes : hors V1 (D-289 Q4) ; preuve que le rejeu ne dépend pas du fuseau du poste qui rejoue.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const PARIS = 'Europe/Paris';
const zoneBefore = process.env.TZ;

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
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
});

/**
 * Horloge fixe des postes et du point (comme `mandat-jalons-suites-deux-postes.test.ts`) : `meetings.schedule` horodate l'objet réunion à
 * l'instant de l'écriture, pas à celui de l'opération ; au rejeu, l'écart (une milliseconde) ferait différer `items`. Écart préexistant,
 * constaté aussi sur la base `b5ab4550c` sans heures ; hors de cette tranche, signalé dans la note.
 */
const at = Date.now() - 3_600_000;
const app = (name: string): BackendApp => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, clock: () => new Date(at) });

async function chain() {
  env = testEnv();
  const root = env.root;
  const a = app('Claire');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const projectId = (await a.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  const claire = (await a.call('access.enableTeam', { confirm: true, accountName: 'Claire' })).currentAccount!;
  const marie = await a.call('access.createAccount', { name: 'Marie Martin' });
  const rw = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [...RW] });
  await a.call('access.assign', { accountId: marie.id, roleId: rw.id, scope: { kind: 'workspace' } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: claire.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: marie.id, bootstrapToken: BOOT })).token;
  const b = app('B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: marie.id });
  return { a, b, p, projectId };
}

const fingerprints = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
const hoursRow = (x: BackendApp, id: string) => x.requireSession().db.get('SELECT start_time, end_time, time_zone FROM meeting_details WHERE meeting_id = ?', id);

describe('heures — fuseau porté par l’opération, jamais relu au rejeu', () => {
  it('planifiée puis déplacée à Paris ; rejouée par un poste à New York : même fuseau partout, tables identiques', async () => {
    process.env.TZ = PARIS;
    const s = await chain();
    const m = await s.a.call('meetings.schedule', { projectId: s.projectId, title: 'COPIL', date: '2026-12-15', hours: { start: '14:00', end: '15:30', timeZone: PARIS } });
    await s.a.call('meetings.setAccess', { meetingId: m.meeting.id, hours: { start: '16:00', end: '17:00', timeZone: PARIS } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    process.env.TZ = 'America/New_York'; // le poste B rejoue dans un autre fuseau
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    for (const x of [s.a, s.p, s.b]) expect(hoursRow(x, m.meeting.id)).toEqual({ start_time: '16:00', end_time: '17:00', time_zone: PARIS });
    const ref = fingerprints(s.p);
    for (const x of [s.a, s.b]) expect(differingTables(fingerprints(x), ref)).toEqual([]);
    expect((await s.b.call('meetings.get', { meetingId: m.meeting.id })).hours).toEqual({ start: '16:00', end: '17:00', timeZone: PARIS });
  });
});
