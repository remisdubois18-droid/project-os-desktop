/**
 * D229-CAPTURE-ARRET (UC-30 ; R-31 : reprise sans perte d'une capture interrompue).
 *
 * Fermeture de l'espace (`workspace.close`) pendant un arrêt de capture (`recordings.stopCapture`) en cours. Ordre des
 * étapes de l'arrêt, et ce qui arrive si la fermeture survient à chacune :
 * - (a) avant que l'arrêt ne commence (il attend son tour derrière un morceau en cours d'écriture) : la libération du
 *   service ferme l'écrivain en gardant le fichier partiel ; l'arrêt échoue ensuite sur la base fermée ;
 * - (b) pendant la finalisation du fichier (`writer.finish` : synchronisation puis fermeture du descripteur, deux
 *   attentes), donc avant la publication : la finalisation continue, publie le fichier sous son nom final, puis la
 *   transaction échoue (base fermée) ;
 * - (c) après la publication et avant la transaction (seuls des relais de promesses les séparent) : même effet que (b) ;
 * - (d) pendant la transaction : impossible (transaction SQLite synchrone, un seul fil d'exécution).
 * Avant le correctif, en (b) et (c), le fichier publié était effacé : la capture, présentée « interrompue » et « à
 * reprendre » à la réouverture, était refusée à la reprise (« Aucun son n'a été écrit… ») et tout était perdu.
 * Correctif : seul un accord retiré (refus relu dans la transaction) efface le fichier ; toute autre erreur lui rend son
 * nom de fichier partiel, sans jamais remplacer un fichier existant.
 *
 * Crochet : l'écrivain de la capture, objet tenu par le service, comme dans l'essai LM3-3 de `recordings.test.ts` ; sa
 * finalisation (ou son ajout) est enveloppée pour fermer l'espace au bon moment. Aucun réglage du produit n'est lu.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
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

describe('D229-CAPTURE-ARRET : fermeture de l’espace pendant l’arrêt d’une capture', () => {
  it('(b) fermeture pendant la finalisation du fichier (avant sa publication) : reprise sans perte', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const { captureId, first } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    w.finish = async () => {
      await app.call('workspace.close');
      return finish();
    };
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toThrow();
    await expectRecoveredWithoutLoss(meetingId, captureId, Buffer.from(first));
  });

  it('(c) fermeture après la publication du fichier, avant la transaction : reprise sans perte', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const { captureId, first } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    w.finish = async () => {
      const done = await finish();
      await app.call('workspace.close');
      return done;
    };
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toThrow();
    await expectRecoveredWithoutLoss(meetingId, captureId, Buffer.from(first));
  });

  // (a) Revue (R4) : le son était déjà gardé ici avant le correctif ; cet essai prouve le compteur recalé (F5), pas le
  // correctif de l'arrêt, que prouvent (b) et (c).
  it('(a) fermeture pendant qu’un arrêt attend son tour derrière un morceau : partiel déjà gardé, compteur recalé (F5), reprise sans perte', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const { captureId, first } = await captureWith300(meetingId);
    const second = chunk(200);
    const w = writerOf(captureId);
    const append = w.append.bind(w);
    let written!: () => void;
    const wasWritten = new Promise<void>((done) => (written = done));
    let release!: () => void;
    const gate = new Promise<void>((done) => (release = done));
    w.append = async (c) => {
      await append(c);
      written();
      await gate;
    };
    const svc = serviceOf();
    const stop = svc.stopCapture.bind(svc);
    let queued!: () => void;
    const wasQueued = new Promise<void>((done) => (queued = done));
    svc.stopCapture = (p) => {
      const pending = stop(p);
      queued();
      return pending;
    };
    const appending = app.call('recordings.appendCapture', { captureId, seq: 1, chunk: second }).then(() => null, (e: unknown) => e);
    await wasWritten;
    const stopping = app.call('recordings.stopCapture', { captureId }).then(() => null, (e: unknown) => e);
    await wasQueued;
    await app.call('workspace.close');
    release();
    expect(await appending).toBeInstanceOf(Error);
    expect(await stopping).toBeInstanceOf(Error);
    await expectRecoveredWithoutLoss(meetingId, captureId, Buffer.concat([first, second]));
  });

  it('(F5) fermeture pendant un ajout, après l’écriture du morceau : compteur recalé sur le partiel, reprise sans perte', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const { captureId, first } = await captureWith300(meetingId);
    const second = chunk(200);
    const w = writerOf(captureId);
    const append = w.append.bind(w);
    w.append = async (c) => {
      await append(c);
      await app.call('workspace.close');
    };
    await expect(app.call('recordings.appendCapture', { captureId, seq: 1, chunk: second })).rejects.toThrow();
    await expectRecoveredWithoutLoss(meetingId, captureId, Buffer.concat([first, second]));
  });

  it('accord retiré pendant l’arrêt (espace ouvert) : comportement inchangé, rien n’est conservé, fichier effacé', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const { captureId } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    w.finish = async () => {
      const done = await finish();
      withdrawDirectly(meetingId);
      return done;
    };
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toMatchObject({ code: 'VALIDATION' });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordings).toEqual([]);
    expect(st.captures).toEqual([expect.objectContaining({ id: captureId, status: 'discarded', keepable: false })]);
    expect(filesOf(meetingId, captureId)).toEqual([]);
    const history = (await app.call('history.list', { limit: 200 })).filter((e) => e.entityKind === 'recording_capture' && e.entityId === captureId).map((e) => e.action);
    expect(history).toContain('discarded');
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
  });

  it('accord retiré puis fermeture pendant l’arrêt : le partiel rendu est retiré à la réouverture (R-31), rien n’est conservé', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const { captureId } = await captureWith300(meetingId);
    const w = writerOf(captureId);
    const finish = w.finish.bind(w);
    w.finish = async () => {
      const done = await finish();
      withdrawDirectly(meetingId);
      await app.call('workspace.close');
      return done;
    };
    await expect(app.call('recordings.stopCapture', { captureId })).rejects.toThrow();
    await app.call('workspace.open', { directory: wsDir });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordings).toEqual([]);
    expect(st.captures).toEqual([expect.objectContaining({ id: captureId, status: 'discarded', keepable: false })]);
    expect(filesOf(meetingId, captureId)).toEqual([]);
  });
});
