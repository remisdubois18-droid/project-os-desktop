/**
 * D229-CAPTURE-ARRET, suite de la revue adverse (UC-30 ; R-31 : reprise sans perte, et rien gardé après un retrait
 * d'accord). Essais écrits par le relecteur de la tranche et repris par ORCH :
 * - R1 : la reprise d'une capture interrompue (`recordings.recoverCapture`) supporte, comme l'arrêt, une fermeture de
 *   l'espace pendant que le son est rangé dans le magasin (D-500) ;
 * - R2, R3 : le son en cours encore là après son rangement (retrait raté, par exemple tenu par un antivirus sous
 *   Windows) : il part à l'ouverture suivante, et l'enregistrement se lit toujours ; effacé avec le son s'il l'est avant ;
 * - R4 : échec de la transaction, espace ouvert : partiel rendu, reprise dans la même session, compté une fois ;
 * - R5 : retrait de l'accord par l'API pendant la finalisation, puis fermeture : rien ne reste.
 * Le reste de l'en-tête est celui de `d229-capture-arret.test.ts`.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import type { SqliteDb } from '../../src/backend/db/sqlite';
import { openWorkspaceDb } from '../helpers/backend';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { retryAudioPurges } from '../../src/backend/modules/recordings/purge';
import { octetsDuSon } from '../helpers/magasin';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let root: string;
let app: BackendApp;
let wsDir: string;
let projectId: string;

const webm = (n: number, fill = 1) => {
  const b = new Uint8Array(n).fill(fill);
  b.set([0x1a, 0x45, 0xdf, 0xa3], 0);
  return b;
};

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-d229-arret-'));
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    clock: () => new Date('2026-10-01T09:00:00Z'),
    secrets: new MemorySecretStore(),
  });
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  await app.call('recordings.setNotice', { notice: NOTICE });
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

/** Réunion avec un accord d'enregistrement en vigueur. */
async function meetingWithConsent(title: string): Promise<string> {
  const meetingId = (await app.call('meetings.schedule', { projectId, title, date: '2026-10-01' })).meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'Alice', role: 'Cheffe de projet' });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  return meetingId;
}

/** Capture démarrée, premier morceau (300 octets) écrit et accusé. */
async function captureWith300(meetingId: string): Promise<{ captureId: string; first: Uint8Array }> {
  const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
  const first = webm(300);
  await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: first });
  return { captureId: c.id, first };
}

interface Writer {
  append(chunk: Uint8Array): Promise<void>;
  finish(): Promise<{ size: number; sha256: string }>;
}
interface Service {
  writers: Map<string, Writer>;
  stopCapture(p: { captureId: string }): Promise<unknown>;
}

/** Service des enregistrements de l'espace ouvert (instance tenue par la session, celle des appels). */
function serviceOf(): Service {
  return app.requireSession().service<Service>('recordings', () => {
    throw new Error('service des enregistrements absent');
  });
}

/** Écrivain en flux de la capture (crochet de l'essai). */
function writerOf(captureId: string): Writer {
  const w = serviceOf().writers.get(captureId);
  if (!w) throw new Error(`écrivain absent pour ${captureId}`);
  return w;
}

/** Fichiers de la capture dans `files/recordings/<réunion>/` (partiel ou publié). */
function filesOf(meetingId: string, captureId: string): string[] {
  const dir = join(wsDir, 'files', 'recordings', meetingId);
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(captureId)).sort() : [];
}

const dirOf = (meetingId: string) => join(wsDir, 'files', 'recordings', meetingId);

describe('D229-CAPTURE-ARRET — revue adverse (R1 à R5)', () => {
  it('R1 reprise (recoverCapture) + fermeture pendant le calcul de l’empreinte du partiel : rien n’est perdu', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId, first } = await captureWith300(meetingId);
    await app.call('workspace.close');
    // son de 24 Mo, en clair comme celui d'une version d'avant D-500 : le ranger prend plusieurs tours de boucle
    const extra = Buffer.alloc(24 * 1024 * 1024, 7);
    writeFileSync(join(dirOf(meetingId), filesOf(meetingId, captureId)[0]!), Buffer.concat([first, extra]));
    const expected = Buffer.concat([Buffer.from(first), extra]);
    await app.call('workspace.open', { directory: wsDir });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures[0]).toMatchObject({ status: 'interrupted', keepable: true });
    // crochet : le portail du micro (injecté au service) ; désarmé juste avant le rangement du son
    const gate = app.microphone as unknown as { disarmMicrophone(id: string): void };
    const orig = gate.disarmMicrophone.bind(gate);
    let armedOnce = false;
    gate.disarmMicrophone = (id: string) => {
      orig(id);
      if (id === captureId && !armedOnce) {
        armedOnce = true;
        setImmediate(() => void app.call('workspace.close'));
      }
    };
    const res = await app.call('recordings.recoverCapture', { captureId, keep: true }).then(() => 'ok', (e: Error) => `refus: ${e.message}`);
    gate.disarmMicrophone = orig;
    console.log('R1 résultat de la reprise interrompue :', res, 'fichiers :', filesOf(meetingId, captureId));
    await app.call('workspace.open', { directory: wsDir });
    const st2 = await app.call('recordings.meeting', { meetingId });
    console.log('R1 après réouverture :', JSON.stringify(st2.captures.map((c) => ({ status: c.status, bytes: c.bytes, keepable: c.keepable }))), 'enregistrements :', st2.recordings.length);
    const again = await app.call('recordings.recoverCapture', { captureId, keep: true }).then(() => 'ok', (e: Error) => `refus: ${e.message}`);
    console.log('R1 seconde reprise :', again);
    const recordings = (await app.call('recordings.meeting', { meetingId })).recordings;
    expect(recordings).toHaveLength(1);
    expect(octetsDuSon(app, recordings[0]!.id)!.equals(expected)).toBe(true);
    expect(res).toMatch(/^refus/); // la fermeture a bien eu lieu pendant la reprise
    expect(filesOf(meetingId, captureId)).toEqual([]);
  }, 60000);

  /** Arrêt réussi, puis le son en cours remis à sa place, comme si un autre programme l'avait retenu. */
  async function stoppedWithPartialLeft(meetingId: string): Promise<{ captureId: string; recordingId: string; first: Uint8Array }> {
    const { captureId, first } = await captureWith300(meetingId);
    const partial = join(dirOf(meetingId), filesOf(meetingId, captureId)[0]!);
    const bytes = readFileSync(partial);
    const rec = await app.call('recordings.stopCapture', { captureId });
    expect(filesOf(meetingId, captureId)).toEqual([]);
    writeFileSync(partial, bytes);
    return { captureId, recordingId: rec.id, first };
  }

  it('R2 son en cours resté après son rangement : retiré à l’ouverture suivante, l’enregistrement se lit toujours', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId, recordingId, first } = await stoppedWithPartialLeft(meetingId);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(filesOf(meetingId, captureId)).toEqual([]);
    expect(octetsDuSon(app, recordingId)).toEqual(Buffer.from(first));
  });

  it('R3 idem R2, mais le son de l’enregistrement est effacé avant : le son en cours part avec lui', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId, recordingId } = await stoppedWithPartialLeft(meetingId);
    const s = app.requireSession();
    s.db.run('UPDATE recordings SET audio_deleted_at = ? WHERE id = ?', s.now(), recordingId);
    s.db.run('INSERT INTO recording_audio_purges (recording_id, requested_at) VALUES (?, ?)', recordingId, s.now());
    retryAudioPurges(s);
    expect(filesOf(meetingId, captureId)).toEqual([]);
    expect(octetsDuSon(app, recordingId)).toBeNull();
  });

  it('R4 échec de transaction espace OUVERT (base verrouillée par une autre connexion) : partiel rendu, reprise dans la même session, compté une fois', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId, first } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    let other: SqliteDb | null = null;
    w.finish = async () => {
      const done = await finish();
      other = openWorkspaceDb(wsDir, join(root, 'settings'));
      other.exec('PRAGMA busy_timeout = 0');
      other.exec('BEGIN IMMEDIATE');
      return done;
    };
    const t0 = Date.now();
    const err = await app.call('recordings.stopCapture', { captureId }).then(() => null, (e: Error) => e);
    console.log('R4 erreur de l’arrêt :', err?.message, (err as { code?: string })?.code, `${Date.now() - t0} ms`);
    (other as SqliteDb | null)?.exec('ROLLBACK');
    (other as SqliteDb | null)?.close();
    console.log('R4 fichiers :', filesOf(meetingId, captureId));
    const st = await app.call('recordings.meeting', { meetingId });
    console.log('R4 capture (même session) :', JSON.stringify(st.captures.map((c) => ({ status: c.status, bytes: c.bytes, keepable: c.keepable }))));
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(await app.call('recordings.recoverCapture', { captureId, keep: true })).toMatchObject({ status: 'recovered' });
    const recs = (await app.call('recordings.meeting', { meetingId })).recordings;
    expect(recs).toHaveLength(1);
    expect(octetsDuSon(app, recs[0]!.id)).toEqual(Buffer.from(first));
    // deuxième arrêt / reprise : refusés, pas de double compte
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toThrow();
    await expect(app.call('recordings.recoverCapture', { captureId, keep: true })).rejects.toThrow();
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toHaveLength(1);
  }, 30000);

  it('R5 retrait par l’API (recordConsent) pendant la finalisation puis fermeture : rien ne reste à la réouverture', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    let withdrawal: Promise<unknown> | null = null;
    w.finish = async () => {
      const done = await finish();
      withdrawal = app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true }).then(() => 'ok', (e: Error) => e.message);
      await new Promise((r) => setImmediate(r));
      await app.call('workspace.close');
      return done;
    };
    const res = await app.call('recordings.stopCapture', { captureId }).then(() => 'ok', (e: Error) => `refus: ${e.message}`);
    console.log('R5 arrêt :', res, 'retrait :', await withdrawal, 'fichiers :', filesOf(meetingId, captureId));
    await app.call('workspace.open', { directory: wsDir });
    const st = await app.call('recordings.meeting', { meetingId });
    console.log('R5 après réouverture :', JSON.stringify(st.captures.map((c) => ({ status: c.status, keepable: c.keepable }))), st.recordings.length, filesOf(meetingId, captureId));
    void statSync;
  });
});
