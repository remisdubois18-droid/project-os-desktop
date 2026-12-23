/**
 * D229-CAPTURE-FERMETURE (UC-30 ; R-31 : micro accordé seulement pendant une capture armée).
 *
 * Fermeture de l'espace (`workspace.close`) pendant une capture : le service des enregistrements est libéré avec les
 * autres (`WorkspaceSession.close` → `dispose()`). Attendu :
 * 1. le micro est désarmé aussitôt (sans attendre l'expiration de l'armement, 60 s) ;
 * 2. l'écrivain du fichier partiel est fermé (aucun descripteur ouvert jusqu'au ramasse-miettes) ;
 * 3. à la réouverture, la capture est « interrompue » et son fichier partiel est gardé, entier (reprise sans perte).
 */
import { existsSync, mkdtempSync, readdirSync, readlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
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
const chunk = (n: number, fill = 2) => new Uint8Array(n).fill(fill);

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-d229-capture-'));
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

/** Fichier partiel d'une capture (`files/recordings/<réunion>/<capture>-….project-os-partial`), ou `null`. */
function partialOf(meetingId: string, captureId: string): string | null {
  const dir = join(wsDir, 'files', 'recordings', meetingId);
  const name = existsSync(dir) ? readdirSync(dir).find((f) => f.startsWith(captureId) && f.endsWith('.project-os-partial')) : undefined;
  return name ? join(dir, name) : null;
}

/** Descripteurs ouverts par ce processus vers un fichier partiel de l'une des captures données (Linux : `/proc/self/fd`). */
function openPartialFds(captureIds: readonly string[]): string[] {
  const links: string[] = [];
  for (const fd of readdirSync('/proc/self/fd')) {
    let target: string;
    try {
      target = readlinkSync(join('/proc/self/fd', fd));
    } catch {
      continue; // descripteur fermé entre la lecture du dossier et celle du lien
    }
    if (target.includes('.project-os-partial') && captureIds.some((id) => target.includes(id))) links.push(target);
  }
  return links;
}

describe('D229-CAPTURE-FERMETURE : fermeture de l’espace pendant une capture', () => {
  it('(1) capture en cours, workspace.close : le micro est désarmé aussitôt (R-31)', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    expect(app.microphone.allows('media', ['audio'])).toBe(true);
    await app.call('workspace.close');
    // Sans espace ouvert, plus aucune capture n'est armée : aucune permission « media » audio n'est accordée.
    expect(app.microphone.isMicrophoneArmed()).toBe(false);
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
  });

  // Motif : la preuve lit la table des descripteurs du processus dans `/proc/self/fd`, qui n'existe que sous Linux.
  // Sous Windows et macOS, l'essai (1) et l'essai (3) restent joués ; seule cette lecture directe est sautée.
  it.skipIf(process.platform !== 'linux')('(2) Linux : après workspace.close, aucun descripteur ouvert vers les fichiers partiels (sans ramasse-miettes)', async () => {
    // Deux écrivains ouverts : une capture en pause (micro désarmé, écrivain ouvert) et une capture en cours.
    const paused = await meetingWithConsent('Comité de pilotage');
    const active = await meetingWithConsent('Revue de lot');
    const p = await app.call('recordings.startCapture', { meetingId: paused, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: p.id, seq: 0, chunk: webm(300) });
    await app.call('recordings.pauseCapture', { captureId: p.id });
    const a = await app.call('recordings.startCapture', { meetingId: active, mimeType: 'audio/ogg' });
    const ogg = webm(250);
    ogg.set([0x4f, 0x67, 0x67, 0x53], 0);
    await app.call('recordings.appendCapture', { captureId: a.id, seq: 0, chunk: ogg });
    // Contrôle de la sonde : avant la fermeture, les deux écrivains tiennent chacun un descripteur.
    expect(openPartialFds([p.id, a.id])).toHaveLength(2);
    await app.call('workspace.close');
    // La fermeture du descripteur part à la fermeture de l'espace (asynchrone, quelques millisecondes) : attente bornée,
    // sans appel au ramasse-miettes ; sans `dispose()`, le descripteur resterait ouvert bien au-delà.
    await vi.waitFor(() => expect(openPartialFds([p.id, a.id])).toEqual([]), { timeout: 2_000, interval: 20 });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
  });

  it('(3) réouverture : capture « interrompue », fichier partiel gardé entier, reprise sans perte', async () => {
    const meetingId = await meetingWithConsent('Comité de pilotage');
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    const first = webm(300);
    const second = chunk(200);
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: first });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: second });
    await app.call('workspace.close');
    // Partiel gardé dès la fermeture (jamais retiré par la libération du service).
    const partial = partialOf(meetingId, c.id);
    expect(partial).not.toBeNull();
    await app.call('workspace.open', { directory: wsDir });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures).toEqual([expect.objectContaining({ id: c.id, status: 'interrupted', bytes: 500, keepable: true })]);
    expect(partialOf(meetingId, c.id)).toBe(partial);
    expect(keptContentsOf(app.requireSession().db)!.captureSize(partial!)).toBe(500);
    const history = (await app.call('history.list', { limit: 200 })).filter((e) => e.entityKind === 'recording_capture' && e.entityId === c.id).map((e) => e.action);
    expect(history).toContain('interrupted');
    // Reprise : la partie synchronisée devient un enregistrement, octet pour octet.
    expect((await app.call('recordings.recoverCapture', { captureId: c.id, keep: true })).status).toBe('recovered');
    const rec = (await app.call('recordings.meeting', { meetingId })).recordings;
    expect(rec).toEqual([expect.objectContaining({ size: 500, fileName: expect.stringMatching(/partielle\.webm$/) })]);
    expect(octetsDuSon(app, rec[0]!.id)).toEqual(Buffer.concat([first, second]));
    expect(partialOf(meetingId, c.id)).toBeNull();
  });
});
