/**
 * Mandat D-288, tranche rd-0e (RD-0e ; RD-2b en partie) — par l'API réelle :
 * - la source du son est choisie au démarrage de la capture (micro seul, ou micro et son du poste) ; le son du poste n'est
 *   armé que pendant la capture qui l'a demandé, sous l'accord d'enregistrement, et retiré par la pause, l'arrêt, l'abandon
 *   ou le retrait de l'accord ; la source est dite dans le résumé de la capture et dans le journal ;
 * - suites de r1-panne : pause puis panne du micro (la pause est fermée, une panne ouverte à la même heure : la salle lit
 *   « interrompu ») ; panne enregistrée même après un envoi de morceau refusé.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { collectionState } from '../../src/renderer/features/meetings/collection-state';

let root: string;
let app: BackendApp;
let now: Date;
let meetingId: string;
let projectId: string;

const NOTICE = { purpose: 'Compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const webm = (n: number) => {
  const b = new Uint8Array(n).fill(1);
  b.set([0x1a, 0x45, 0xdf, 0xa3], 0);
  return b;
};

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-rd0e-'));
  now = new Date('2026-12-11T09:00:00Z');
  app = new BackendApp({
    settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false,
    defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Claire', clock: () => now, secrets: new MemorySecretStore(), codeRequirement: 'off',
  });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Tablettes', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Visio avec le prestataire', date: '2026-12-11' })).meeting.id;
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function granted() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
}
const summaries = (kind: string) =>
  app.requireSession().db.all<{ data: string }>('SELECT data FROM events WHERE entity_kind = ? ORDER BY rowid', kind).map((r) => String((JSON.parse(r.data) as { summary?: string }).summary ?? ''));
const journal = () => summaries('recording_capture');

describe('source du son choisie au démarrage', () => {
  it('le contrat accepte les deux sources et refuse toute autre valeur', () => {
    const s = API_PARAM_SCHEMAS['recordings.startCapture']!;
    expect(s.safeParse({ meetingId: 'm1', mimeType: 'audio/webm' }).success).toBe(true);
    expect(s.safeParse({ meetingId: 'm1', mimeType: 'audio/webm', audioSource: 'microphone' }).success).toBe(true);
    expect(s.safeParse({ meetingId: 'm1', mimeType: 'audio/webm', audioSource: 'microphone+system' }).success).toBe(true);
    expect(s.safeParse({ meetingId: 'm1', mimeType: 'audio/webm', audioSource: 'system' }).success).toBe(false);
    expect(s.safeParse({ meetingId: 'm1', mimeType: 'audio/webm', audioSource: 'screen' }).success).toBe(false);
  });

  it('sans accord : refus, ni micro ni son du poste armés', async () => {
    await expect(app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone+system' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(app.microphone.allows('media', [])).toBe(false);
    expect(app.microphone.isSystemAudioArmed()).toBe(false);
  });

  it('micro seul (défaut) : son du poste jamais armé ; source dite « micro »', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    expect(c.audioSource).toBe('microphone');
    expect(app.microphone.allows('media', ['audio'])).toBe(true);
    expect(app.microphone.allows('media', [])).toBe(false);
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(200) });
    expect(app.microphone.isSystemAudioArmed()).toBe(false);
    expect(journal()[0]).toMatch(/^Capture du micro démarrée/);
  });

  it('micro et son du poste : armé pendant la capture, renouvelé par chaque morceau, retiré en pause et rendu à la reprise, retiré à l’arrêt', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone+system' });
    expect(c.audioSource).toBe('microphone+system');
    expect(app.microphone.allows('media', [])).toBe(true);
    expect(app.microphone.allows('media', [])).toBe(false); // une seule demande d'écran par capture
    expect(app.microphone.allows('media', ['audio'])).toBe(true);
    expect(app.microphone.allows('media', ['video'])).toBe(false);
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(200) });
    expect(app.microphone.isSystemAudioArmed()).toBe(true);
    await app.call('recordings.pauseCapture', { captureId: c.id });
    expect(app.microphone.allows('media', [])).toBe(false);
    const resumed = await app.call('recordings.resumeCapture', { captureId: c.id });
    expect(resumed.audioSource).toBe('microphone+system');
    expect(app.microphone.isSystemAudioArmed()).toBe(true);
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures[0]).toMatchObject({ audioSource: 'microphone+system' });
    await app.call('recordings.stopCapture', { captureId: c.id });
    expect(app.microphone.allows('media', [])).toBe(false);
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    const j = journal();
    expect(j[0]).toMatch(/^Capture du micro et du son du poste démarrée/);
    expect(summaries('recording').at(-1)).toMatch(/micro et son du poste/);
  });

  it('accord retiré pendant la capture : son du poste retiré avec le micro', async () => {
    await granted();
    await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone+system' });
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(app.microphone.allows('media', [])).toBe(false);
    expect(app.microphone.isSystemAudioArmed()).toBe(false);
  });

  it('abandon : son du poste retiré', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone+system' });
    await app.call('recordings.abortCapture', { captureId: c.id });
    expect(app.microphone.isSystemAudioArmed()).toBe(false);
  });
});

describe('suites de r1-panne', () => {
  it('passage 1 : pause puis panne du micro → la pause est fermée, une panne s’ouvre à la même heure ; la salle lit « interrompu »', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(200) });
    now = new Date('2026-12-11T09:05:00Z');
    await app.call('recordings.pauseCapture', { captureId: c.id });
    expect(collectionState((await app.call('recordings.meeting', { meetingId })).captures)).toBe('suspendue');
    now = new Date('2026-12-11T09:07:00Z');
    const after = await app.call('recordings.pauseCapture', { captureId: c.id, cause: 'device' });
    expect(after.status).toBe('paused');
    expect(after.gaps).toEqual([
      { kind: 'pause', from: '2026-12-11T09:05:00.000Z', to: '2026-12-11T09:07:00.000Z', atMs: 300_000 },
      { kind: 'panne', from: '2026-12-11T09:07:00.000Z', to: null, atMs: 300_000 },
    ]);
    expect(collectionState((await app.call('recordings.meeting', { meetingId })).captures)).toBe('interrompue');
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    // Second signal de panne (enregistreur puis envoi refusé) : rien ne change.
    now = new Date('2026-12-11T09:08:00Z');
    const again = await app.call('recordings.pauseCapture', { captureId: c.id, cause: 'device' });
    expect(again.gaps).toEqual(after.gaps);
    expect(journal().filter((s) => /arrêt du micro/.test(s))).toHaveLength(1);
    // Une pause demandée par Claire sur une capture déjà en pause reste refusée, comme avant.
    await expect(app.call('recordings.pauseCapture', { captureId: c.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est pas en cours/) });
    // Reprise : la panne est fermée, la salle relit « en cours ».
    now = new Date('2026-12-11T09:10:00Z');
    const r = await app.call('recordings.resumeCapture', { captureId: c.id });
    expect(r.gaps?.at(-1)).toMatchObject({ kind: 'panne', to: '2026-12-11T09:10:00.000Z' });
    expect(collectionState((await app.call('recordings.meeting', { meetingId })).captures)).toBe('active');
  });

  it('passage 2 : panne enregistrée même si un envoi de morceau a été refusé avant', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(200) });
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 5, chunk: webm(10) })).rejects.toMatchObject({ code: 'CONFLICT' });
    now = new Date('2026-12-11T09:03:00Z');
    const p = await app.call('recordings.pauseCapture', { captureId: c.id, cause: 'device' });
    expect(p.gaps?.map((g) => [g.kind, g.to])).toEqual([['panne', null]]);
    expect(collectionState((await app.call('recordings.meeting', { meetingId })).captures)).toBe('interrompue');
  });
});
