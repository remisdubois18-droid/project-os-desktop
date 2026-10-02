/**
 * Contrôle d'intégrité du journal (`backup.auditIntegrity`, coordination) sur une copie dont K a retiré les lignes
 * propres au poste d'origine (`docs/CONTRACTS.md` §9.1 point 8, R-35, Q3 ; ligne `UC42.citations-anciennes-equipe` du
 * registre) : les numéros relevés par K (`retiredStationEventRanges`) sont dits « lignes propres au poste d'origine
 * retirées », jamais une lacune ; toute autre lacune reste une anomalie. Déclaration réelle de M (enregistrements).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { AuditService } from '../../src/backend/modules/backup/audit';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

const real = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });

/** Origine en équipe avec l'historique d'un enregistrement (genres propres au poste déclarés par M). */
async function origin() {
  env = testEnv();
  const a = real('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const meetingId = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(env.root, 'sources'));
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  // Une ligne de contenu après l'enregistrement : les numéros retirés sont au milieu de la numérotation.
  await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Après l’enregistrement' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { a, camille };
}

async function point(a: BackendApp) {
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = real('Point');
  await openPointWorkspace(p, join(env.root, 'point'), archive);
  return p;
}

describe('Contrôle d’intégrité : lignes propres au poste d’origine retirées (§9.1 point 8)', () => {
  it('copie du point : numéros retirés expliqués, aucune lacune ; une vraie lacune reste une anomalie', async () => {
    const o = await origin();
    const p = await point(o.a);
    const ranges = retiredStationEventRanges(p.requireSession().db);
    const retired = ranges.reduce((n, r) => n + r.count, 0);
    expect(retired).toBeGreaterThan(0);

    const audit = new AuditService(p.requireSession());
    const ok = audit.integrity();
    expect(ok).toMatchObject({ ok: true, missing: 0, retiredStationEvents: retired, protections: { noUpdate: true, noDelete: true } });
    const text = ok.messages.join(' ');
    expect(text).toContain('Lignes propres au poste d’origine retirées de cette copie (R-35, Q3)');
    expect(text).toContain(`${retired} numéro(s)`);
    expect(text).toContain(`n° ${ranges[0]!.first}`);
    expect(text).not.toMatch(/manquant/);

    // Origine : rien n'a été retiré, contrôle inchangé.
    expect(await o.a.call('backup.auditIntegrity')).toMatchObject({ ok: true, missing: 0, retiredStationEvents: 0 });

    // Altération hors application d'une ligne gardée : lacune signalée malgré le relevé.
    const db = p.requireSession().db;
    const kept = db.get<{ seq: number }>('SELECT MAX(seq) AS seq FROM events WHERE seq < ?', ranges[0]!.first)!.seq;
    db.exec('DROP TRIGGER events_no_delete');
    db.run('DELETE FROM events WHERE seq = ?', kept);
    const ko = audit.integrity();
    expect(ko).toMatchObject({ ok: false, missing: 1, retiredStationEvents: retired });
    expect(ko.messages.join(' ')).toMatch(/1 numéro\(s\) d’événement manquant\(s\)/);
  });

  it('une plage relevée ne couvre que des numéros réellement absents (ligne présente dans la plage : pas comptée)', async () => {
    const o = await origin();
    const p = await point(o.a);
    const db = p.requireSession().db;
    const r = retiredStationEventRanges(db)[0]!;
    // Relevé faussé : une plage qui prétend couvrir une ligne gardée n'en efface pas l'absence ailleurs.
    const kept = db.get<{ seq: number }>('SELECT MAX(seq) AS seq FROM events WHERE seq < ?', r.first)!.seq;
    db.run('INSERT INTO sync_station_event_ranges (first_seq, last_seq, count, context, removed_at) VALUES (?, ?, 1, ?, ?)', kept, kept, 'join', new Date().toISOString());
    const res = new AuditService(p.requireSession()).integrity();
    expect(res.retiredStationEvents).toBe(retiredStationEventRanges(db).reduce((n, x) => n + x.count, 0) - 1);
    expect(res).toMatchObject({ ok: true, missing: 0 });
  });

  it('espace rejoint par un second poste (`sync.join`) : relevé reproduit, contrôle d’intégrité vert', async () => {
    const o = await origin();
    const p = await point(o.a);
    const authority = new PointAuthority(p, join(env.root, 'point'));
    authorities.push(authority);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await o.a.call('sync.configure', { url, profile: 'poste' });
    const token = (await o.a.call('sync.issueAccountToken', { accountId: o.camille.id, bootstrapToken: BOOT })).token;
    const b = real('Second-poste');
    await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
    const retired = retiredStationEventRanges(b.requireSession().db).reduce((n, r) => n + r.count, 0);
    expect(retired).toBeGreaterThan(0);
    // Aucun compte encore choisi sur ce poste (« Membres et rôles ») : contrôle lu directement sur l'espace rejoint.
    const res = new AuditService(b.requireSession()).integrity();
    expect(res).toMatchObject({ ok: true, missing: 0, retiredStationEvents: retired });
    expect(res.messages.join(' ')).toContain('Lignes propres au poste d’origine retirées de cette copie');
  });
});
