/**
 * Précisions d'accès des méthodes d'enregistrement de M (LIV-20260928-1355-K ; reprise de l'essai E25 de la revue
 * M2R2-M) en mode équipe : un compte qui lit et écrit sur le projet extrait les actions d'une transcription ; un compte
 * qui écrit sans lire est refusé sans qu'aucune demande parte vers l'assistant.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-cle-SIMULEE-QXZW-0025';
let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());
afterEach(() => {
  app?.dispose();
  rmSync(root, { recursive: true, force: true });
});

const WS = { kind: 'workspace' } as const;

it('mode équipe : lecture et écriture sur le projet → extraction ; écriture sans lecture → refus, rien n’est envoyé', async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-access-rec-'));
  app = new BackendApp({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'Équipe' });
  const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  const audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  const provider = async (providerId: string) => {
    let c = await app.call('providers.create', { providerId, baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    await app.call('providers.test', { id: c.id });
    c = await app.call('providers.get', { id: c.id });
    return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  };
  await app.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const engine = await provider('transcription-external');
  const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
  const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: pv.fingerprint, consent: true });
  const assistant = await provider('openai');

  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const role = async (name: string, permissions: AccessPermission[], accountName: string) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name: accountName });
    const r = await app.call('access.createRole', { name, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: r.id, scope: { kind: 'project', projectId } });
    return acc;
  };
  const lou = await role('Lecture et écriture', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: WS }], 'Lou');
  const max = await role('Écriture seule', [{ grant: { kind: 'nature', nature: 'write' }, scope: WS }], 'Max');
  const input = { transcriptId: t.id, configId: assistant.id, targetTypeKey: 'action' };
  const chats = () => server.requests.filter((x) => x.path.endsWith('/chat/completions')).length;

  // Lou : préparation et extraction permises (cibles résolues à la portée du projet), propositions créées.
  await app.call('access.selectAccount', { accountId: lou.id });
  const ex = await app.call('recordings.previewExtraction', input);
  const before = chats();
  const done = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
  expect(done.run.outcome).toBe('proposed');
  expect(chats()).toBeGreaterThan(before);

  // Max : aucune lecture ; la préparation est refusée, l'extraction aussi (ou échoue), et rien n'est envoyé.
  await app.call('access.selectAccount', { accountId: max.id });
  await expect(app.call('recordings.previewExtraction', input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  const beforeMax = chats();
  const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint, confirmRepeat: true } as never).then(
    (x) => ({ ok: true, outcome: (x as { run: { outcome: string } }).run.outcome }),
    (e: { code?: string }) => ({ ok: false, code: e.code }),
  );
  console.info('[access] extraction par Max (écriture sans lecture) :', JSON.stringify(r));
  expect(r).not.toMatchObject({ ok: true, outcome: 'proposed' });
  expect(chats()).toBe(beforeMax);
});
