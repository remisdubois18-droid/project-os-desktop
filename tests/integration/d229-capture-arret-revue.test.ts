/**
 * D229-CAPTURE-ARRET, suite de la revue adverse (UC-30 ; R-31 : reprise sans perte, et rien gardé après un retrait
 * d'accord). Essais écrits par le relecteur de la tranche et repris par ORCH :
 * - R1 : la reprise d'une capture interrompue (`recordings.recoverCapture`) avait le défaut de l'arrêt : une fermeture de
 *   l'espace pendant le calcul de l'empreinte du partiel publiait puis effaçait le fichier ;
 * - R2, R3 : le partiel encore là après la publication (lien physique resté quand son retrait échoue, par exemple tenu par
 *   un antivirus sous Windows) : le renommage de retour échoue ; le nom final seul est alors retiré, le son reste sous le
 *   nom partiel (reprise possible, ou purge si l'accord est retiré) ;
 * - R4 : échec de la transaction, espace ouvert : partiel rendu, reprise dans la même session, compté une fois ;
 * - R5 : retrait de l'accord par l'API pendant la finalisation, puis fermeture : rien ne reste.
 * Le reste de l'en-tête est celui de `d229-capture-arret.test.ts`.
 */
import { appendFileSync, existsSync, linkSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import type { SqliteDb } from '../../src/backend/db/sqlite';
import { openWorkspaceDb } from '../helpers/backend';
import { MemorySecretStore } from '../../src/backend/app/secrets';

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
const chunk = (n: number, fill = 2) => new Uint8Array(n).fill(fill);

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
    codeRequirement: 'off',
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

/** Retrait d'accord inscrit directement dans la base (sans attendre la file de la capture, comme LM3-3). */
function withdrawDirectly(meetingId: string): void {
  app
    .requireSession()
    .db.run(
      "INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name) VALUES ('retrait-arret', ?, ?, 'recording', 'withdrawn', 1, NULL, NULL, '[]', ?, 'Testeur')",
      meetingId,
      projectId,
      '2026-10-01T09:00:00.000Z',
    );
}

/**
 * Après la fermeture : un seul fichier, le partiel, octet pour octet ; à la réouverture, capture « interrompue », compteur
 * juste, « à reprendre » ; la reprise donne un enregistrement identique à tout ce qui avait été accusé.
 */
async function expectRecoveredWithoutLoss(meetingId: string, captureId: string, expected: Buffer): Promise<void> {
  const files = filesOf(meetingId, captureId);
  // `soft` : sur le produit fautif, la suite de l'essai montre aussi le refus de la reprise.
  expect.soft(files).toHaveLength(1);
  expect.soft(files[0] ?? '').toMatch(/\.project-os-partial$/);
  if (files[0]) expect.soft(Buffer.compare(readFileSync(join(wsDir, 'files', 'recordings', meetingId, files[0])), expected)).toBe(0);
  await app.call('workspace.open', { directory: wsDir });
  expect(app.microphone.allows('media', ['audio'])).toBe(false);
  const st = await app.call('recordings.meeting', { meetingId });
  expect(st.recordings).toEqual([]);
  expect(st.captures).toEqual([expect.objectContaining({ id: captureId, status: 'interrupted', bytes: expected.length, keepable: true })]);
  expect(await app.call('recordings.recoverCapture', { captureId, keep: true })).toMatchObject({ status: 'recovered' });
  const recordings = (await app.call('recordings.meeting', { meetingId })).recordings;
  expect(recordings).toEqual([expect.objectContaining({ size: expected.length, fileName: expect.stringMatching(/partielle\.webm$/) })]);
  const row = app.requireSession().db.get<{ file_path: string }>('SELECT file_path FROM recordings WHERE id = ?', recordings[0]!.id)!;
  expect(Buffer.compare(readFileSync(join(wsDir, row.file_path)), expected)).toBe(0);
  // Plus aucun partiel : un seul fichier, celui de l'enregistrement.
  expect(filesOf(meetingId, captureId)).toEqual([row.file_path.split('/').pop()]);
}


const dirOf = (meetingId: string) => join(wsDir, 'files', 'recordings', meetingId);

describe('D229-CAPTURE-ARRET — revue adverse (R1 à R5)', () => {
  it('R1 reprise (recoverCapture) + fermeture pendant le calcul de l’empreinte du partiel : rien n’est perdu', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId, first } = await captureWith300(meetingId);
    await app.call('workspace.close');
    // partiel grossi sur le disque (≈ 24 Mo) pour que l'empreinte prenne plusieurs tours de boucle
    const partial = join(dirOf(meetingId), filesOf(meetingId, captureId)[0]!);
    const extra = Buffer.alloc(24 * 1024 * 1024, 7);
    appendFileSync(partial, extra);
    const expected = Buffer.concat([Buffer.from(first), extra]);
    await app.call('workspace.open', { directory: wsDir });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures[0]).toMatchObject({ status: 'interrupted', keepable: true });
    // crochet : le portail du micro (injecté au service) ; désarmé juste avant la publication du partiel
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
    const row = app.requireSession().db.get<{ file_path: string }>('SELECT file_path FROM recordings WHERE id = ?', recordings[0]!.id)!;
    expect(Buffer.compare(readFileSync(join(wsDir, row.file_path)), expected)).toBe(0);
  }, 60000);

  it('R2 partiel resté après la publication (retrait du partiel raté, hard link) puis fermeture pendant l’arrêt : reprise possible', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId, first } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    w.finish = async () => {
      const done = await finish();
      const fin = join(dirOf(meetingId), filesOf(meetingId, captureId)[0]!);
      linkSync(fin, `${fin}.project-os-partial`); // simule removeQuietly(partiel) en échec (Windows : fichier tenu)
      await app.call('workspace.close');
      return done;
    };
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toThrow();
    console.log('R2 fichiers après la fermeture :', filesOf(meetingId, captureId));
    await app.call('workspace.open', { directory: wsDir });
    console.log('R2 capture :', JSON.stringify((await app.call('recordings.meeting', { meetingId })).captures));
    const res = await app.call('recordings.recoverCapture', { captureId, keep: true }).then(() => 'ok', (e: Error) => `refus: ${e.message}`);
    console.log('R2 reprise :', res, 'fichiers :', filesOf(meetingId, captureId));
    expect(res).toBe('ok');
    void first;
  });

  it('R3 idem R2 mais accord retiré avant la fermeture : à la réouverture, aucun fichier audio ne doit rester (R-31)', async () => {
    const meetingId = await meetingWithConsent('Comité');
    const { captureId } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    w.finish = async () => {
      const done = await finish();
      const fin = join(dirOf(meetingId), filesOf(meetingId, captureId)[0]!);
      linkSync(fin, `${fin}.project-os-partial`);
      withdrawDirectly(meetingId);
      await app.call('workspace.close');
      return done;
    };
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toThrow();
    await app.call('workspace.open', { directory: wsDir });
    const st = await app.call('recordings.meeting', { meetingId });
    console.log('R3 capture :', JSON.stringify(st.captures.map((c) => c.status)), 'fichiers restants :', filesOf(meetingId, captureId));
    expect(filesOf(meetingId, captureId)).toEqual([]);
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
    const row = app.requireSession().db.get<{ file_path: string }>('SELECT file_path FROM recordings WHERE id = ?', recs[0]!.id)!;
    expect(Buffer.compare(readFileSync(join(wsDir, row.file_path)), Buffer.from(first))).toBe(0);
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
