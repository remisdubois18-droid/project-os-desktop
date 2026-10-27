/**
 * CORR-RESTES-V36 (UC-22) : un projet clôturé est en lecture seule aussi pour les partages d'enregistrement (R-35).
 * Par l'API réelle, en mode équipe : partage, publication des actions extraites, demande et décision d'accès sont refusés
 * avec le message commun des autres modules ; l'aperçu, la liste et la lecture restent permis ; projet ouvert : inchangé.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { authorizationSinces } from '../../src/core/contracts/api/recordingShares';
import { newId } from '../../src/core/domain/ids';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-SIMULEE-CLOT-0042';
const CLOS = /clôturé ou archivé/;
const retention = { durationDays: null, justification: '', dueAt: null, automatic: false };

let assistant: SimulatedAssistantServer;
let env: TestEnv;
let a: BackendApp;

beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({ key: KEY, transcript: 'Lou présente le budget.', reply: () => JSON.stringify({ actions: [{ title: 'Préparer le budget révisé', assignee: null, due: null, excerpt: null }] }) });
});
afterAll(() => assistant.close());
afterEach(() => env.cleanup());

const refused = (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string; message?: string }) => `${e.code} ${e.message}`);

async function ready() {
  env = testEnv();
  a = env.makeApp({ settingsDir: join(env.root, 'reglages'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  await a.call('access.enableTeam', { confirm: true });
  const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-09-14' })).meeting.id;
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  let c = await a.call('providers.create', { providerId: 'transcription-external', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
  c = await a.call('providers.setKey', { id: c.id, key: KEY });
  await a.call('providers.test', { id: c.id });
  c = await a.call('providers.get', { id: c.id });
  c = await a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  const current = await a.call('recordingShares.authorization');
  await a.call('recordingShares.setAuthorization', { future: true, past: true, ...authorizationSinces(current, { future: true, past: true }, new Date().toISOString()) });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 3)]));
  const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: c.id });
  await a.call('recordings.transcribe', { recordingId: rec.id, configId: c.id, fingerprint: pv.fingerprint, consent: true });
  const preview = await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' });
  expect(preview.allowed, `aperçu : ${preview.refusal}`).toBe(true);
  const publish = {
    recordingId: rec.id, projectId, kind: 'transcript' as const, version: preview.version!, sizeBytes: preview.sizeBytes!, contentSha256: preview.contentSha256!,
    coveringScope: preview.coveringScope!, authorizationRef: preview.authorizationRef!, authorAccountId: a.requireSession().actor.id, retention,
  };
  return { projectId, meetingId, rec, publish };
}

async function close(projectId: string) {
  const rev = (await a.call('projects.get', { id: projectId })).project.rev;
  await a.call('projects.close', { id: projectId, rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
}

describe('UC-22 : projet clôturé, partages d’enregistrement en lecture seule', () => {
  it('projet ouvert : le partage fonctionne comme avant', async () => {
    const { publish, projectId } = await ready();
    const share = await a.call('recordingShares.publish', publish);
    expect(share.state).toBe('active');
    expect(await a.call('recordingShares.list', { projectId })).toHaveLength(1);
  }, 60_000);

  it('projet clôturé : partage, actions extraites, demande et décision refusés ; aperçu et liste permis', async () => {
    const { publish, projectId, meetingId, rec } = await ready();
    const grant = await a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId });
    await close(projectId);
    const db = a.requireSession().db;
    const count = (t: string) => db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n;
    expect(await refused(a.call('recordingShares.publish', publish))).toMatch(CLOS);
    expect(await refused(a.call('recordingShares.publishProposals', { extractionId: newId(), projectId, proposals: [{ proposalId: newId(), targetTypeKey: 'action', payload: { title: 'T', fields: {} } }] }))).toMatch(CLOS);
    expect(await refused(a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId }))).toMatch(CLOS);
    expect(await refused(a.call('recordingShares.decideGrant', { grantId: grant.id, accepted: true }))).toMatch(CLOS);
    expect(count('recording_shares')).toBe(0);
    expect(count('recording_share_grants')).toBe(1);
    expect((await a.call('recordingShares.grants', {})).map((g) => g.state)).toEqual(['pending']);
    expect(await a.call('recordingShares.list', { projectId })).toEqual([]);
    expect((await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' })).projectId).toBe(projectId);
  }, 60_000);
});
