/**
 * Mandat D-288, tranche r3-micro (RD-1b, partie micro ; décision D-304 du propriétaire) — test du micro avant la séance.
 *
 * Sur l'application backend réelle (espace temporaire, garde du micro de l'application) :
 * - le test arme le micro **sans accord d'enregistrement**, pour 30 secondes au plus, puis le désarme à l'arrêt ;
 * - l'échéance le désarme seule ; le test ne se renouvelle pas ;
 * - refusé pendant une capture (en cours ou en pause) ; une capture ne démarre pas pendant un test (garde inchangée) ;
 * - **rien n'est écrit** : toutes les tables et tous les fichiers de l'espace sont identiques avant et après ;
 * - projet clôturé : refusé ; compte sans droit d'écriture sur les enregistrements : refusé ; micro jamais armé ;
 * - fermeture de l'espace pendant un test : micro rendu aussitôt.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { MICROPHONE_TEST_MAX_MS } from '../../src/core/contracts/api/recordings';
import { testEnv, type TestEnv } from '../helpers/backend';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const WS = { kind: 'workspace' } as const;

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let meetingId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'Espace de Claire' });
  projectId = (await app.call('projects.create', { name: 'Refonte de l’accueil', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'COPIL', date: '2026-12-10' })).meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'Marie Martin', role: 'Sponsor' });
  await app.call('recordings.setNotice', { notice: NOTICE });
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

/** Empreinte de toutes les tables de l'espace (lignes triées). */
function tables(a: BackendApp): Record<string, string> {
  const db = a.requireSession().db;
  const out: Record<string, string> = {};
  for (const t of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)) {
    out[t.name] = db
      .all<Record<string, unknown>>(`SELECT * FROM "${t.name}"`)
      .map((r) => JSON.stringify(r))
      .sort()
      .join('\n');
  }
  return out;
}

/** Fichiers de l'espace hors base (chemin et taille) : aucun fichier créé, aucun fichier changé de taille. */
function files(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (!/\.(db|sqlite)(-wal|-shm|-journal)?$/i.test(e.name)) out.push(`${relative(dir, p)} ${statSync(p).size}`);
    }
  };
  walk(dir);
  return out.sort();
}

const micAllowed = () => app.microphone.allows('media', ['audio']);

describe('r3-micro — test du micro, sans accord et sans écriture (D-304)', () => {
  it('armé puis désarmé, sans accord d’enregistrement ; 30 s au plus ; tables et fichiers identiques avant et après', async () => {
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordingConsent).toBeNull(); // aucun accord : le test n'en demande pas
    const beforeTables = tables(app);
    const beforeFiles = files(wsDir);
    expect(micAllowed()).toBe(false); // sans test armé, le micro reste refusé (garde inchangée)

    const t0 = Date.now();
    const started = await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    expect(started.testId).toMatch(/^[0-9a-f-]{36}$/);
    const until = Date.parse(started.until);
    expect(until - t0).toBeGreaterThan(MICROPHONE_TEST_MAX_MS - 2_000);
    expect(until - t0).toBeLessThanOrEqual(MICROPHONE_TEST_MAX_MS + 50);
    expect(micAllowed()).toBe(true);
    expect(app.microphone.allows('media', ['audio', 'video'])).toBe(false); // jamais la caméra

    const stopped = await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: started.testId });
    expect(stopped.testId).toBe(started.testId);
    expect(micAllowed()).toBe(false);

    expect(tables(app)).toEqual(beforeTables);
    expect(files(wsDir)).toEqual(beforeFiles);
  });

  it('non renouvelé : un second départ pendant le test est refusé ; un départ avec un identifiant aussi ; échéance → désarmé seul', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T08:30:00.000Z'));
    // La garde garde la fonction `Date.now` d'origine (prise à sa construction) : elle suit ici l'horloge simulée,
    // comme en production où garde et service lisent la même horloge du système.
    (app.microphone as unknown as { now: () => number }).now = () => Date.now();
    const started = await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Un test du micro est déjà en cours \(encore 30 secondes\)/) });
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start', testId: started.testId })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ne se renouvelle pas/) });
    vi.setSystemTime(new Date('2026-12-10T08:30:29.999Z'));
    expect(micAllowed()).toBe(true);
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start' })).rejects.toMatchObject({ message: expect.stringMatching(/encore 1 seconde\)/) });
    vi.setSystemTime(new Date('2026-12-10T08:30:30.000Z'));
    expect(micAllowed()).toBe(false); // échéance : désarmé sans appel
    // Un nouveau test (autre identifiant) peut être lancé par un nouveau geste après l'échéance.
    const again = await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    expect(again.testId).not.toBe(started.testId);
    expect(micAllowed()).toBe(true);
    // L'arrêt depuis une autre réunion ne retire pas le test.
    const other = (await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-12-11' })).meeting.id;
    await app.call('recordings.testMicrophone', { meetingId: other, action: 'stop', testId: again.testId });
    expect(micAllowed()).toBe(true);
    // L'arrêt de l'ancien test ne retire pas le nouveau.
    await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: started.testId });
    expect(micAllowed()).toBe(true);
    await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: again.testId });
    expect(micAllowed()).toBe(false);
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'stop' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('refusé pendant une capture (en cours, en pause) ; une capture ne démarre pas pendant un test ; l’arrêt d’un test ne désarme jamais une capture', async () => {
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const cap = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Une autre capture utilise déjà le micro/) });
    // Un identifiant de capture passé à l'arrêt du test ne désarme pas la capture.
    await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: cap.id });
    expect(micAllowed()).toBe(true);
    await app.call('recordings.pauseCapture', { captureId: cap.id });
    expect(micAllowed()).toBe(false);
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Une autre capture utilise déjà le micro/) });
    expect(micAllowed()).toBe(false);
    await app.call('recordings.abortCapture', { captureId: cap.id });

    // Pendant un test, la capture est refusée par la garde, sans ligne écrite ; après l'arrêt du test, elle démarre (accord exigé).
    const t = await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    const captures = (await app.call('recordings.captures', { meetingId })).length;
    await expect(app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Une autre capture utilise déjà le micro/) });
    expect(await app.call('recordings.captures', { meetingId })).toHaveLength(captures);
    await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: t.testId });
    const cap2 = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    expect(cap2.status).toBe('active');
    expect(micAllowed()).toBe(true);
    await app.call('recordings.abortCapture', { captureId: cap2.id });
  });

  it('projet clôturé : test refusé, micro jamais armé ; réunion inconnue : refusée', async () => {
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const before = tables(app);
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(micAllowed()).toBe(false);
    await expect(app.call('recordings.testMicrophone', { meetingId: '0f8fad5b-d9cb-469f-a165-70867728950e', action: 'start' })).rejects.toBeTruthy();
    expect(micAllowed()).toBe(false);
    expect(tables(app)).toEqual(before);
  });

  it('compte sans droit d’écriture sur les enregistrements : refusé, micro jamais armé ; compte qui écrit : permis', async () => {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
    const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
    const role = async (name: string, permissions: AccessPermission[], accountName: string) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name: accountName });
      const r = await app.call('access.createRole', { name, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope: { kind: 'project', projectId } });
      return acc;
    };
    const lecteur = await role('Lecture seule', [READS], 'Paul Durand');
    const redacteur = await role('Lecture et écriture', [READS, WRITES], 'Marie Martin');
    await app.call('access.selectAccount', { accountId: lecteur.id });
    await expect(app.call('recordings.testMicrophone', { meetingId, action: 'start' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(micAllowed()).toBe(false);
    await app.call('access.selectAccount', { accountId: redacteur.id });
    const t = await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    expect(micAllowed()).toBe(true);
    await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: t.testId });
    expect(micAllowed()).toBe(false);
  });

  it('fermeture de l’espace pendant un test : micro rendu aussitôt ; à la réouverture, un nouveau test est permis', async () => {
    await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    expect(micAllowed()).toBe(true);
    await app.call('workspace.close');
    expect(micAllowed()).toBe(false);
    await app.call('workspace.open', { directory: wsDir });
    const t = await app.call('recordings.testMicrophone', { meetingId, action: 'start' });
    expect(micAllowed()).toBe(true);
    await app.call('recordings.testMicrophone', { meetingId, action: 'stop', testId: t.testId });
  });
});
