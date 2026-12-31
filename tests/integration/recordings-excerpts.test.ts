/**
 * Chantier M, K-14 étape 0 (LIV-20261002-1000-M) :
 * - ADK9-6, point (h) : la citation d'une action extraite d'une transcription est rangée dans
 *   `recording_excerpts` (propre au poste) ; la proposition ne porte que la mention « issue d'un enregistrement non
 *   partagé ». Recherche du texte brut de la citation : absent de `proposals` ; présent seulement dans la transcription
 *   et `recording_excerpts` (tables locales).
 * ADK9-4, point (f) : migration `recordings.0003_author_account` rejouée sur des lignes existantes (la colonne est retirée
 * ensuite par `recordings.0014_drop_author_account`, D-460 ; essai du retrait dans `d460-colonnes-compte.test.ts`).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { recordingsMigrations } from '../../src/backend/modules/recordings/migrations';
import { UNSHARED_RECORDING_MENTION } from '../../src/core/contracts/api/recordings';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-SIMULEE-QXZW-0099';
/** Citation reconnaissable, rendue par l'assistant simulé comme passage justificatif de l'action. */
const CITATION = 'CITATION-PRIVEE-du-comite-0042 Alice enverra le compte rendu';

let assistant: SimulatedAssistantServer;
let env: TestEnv;
let root: string;
beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({
    key: KEY,
    transcript: CITATION,
    reply: () => JSON.stringify({ actions: [{ title: 'Envoyer le compte rendu', assignee: null, due: null, excerpt: CITATION }, { title: 'Préparer le budget', assignee: null, due: null, excerpt: null }] }),
  });
});
afterAll(() => assistant.close());
afterEach(async () => {
  now = null;
  env.cleanup();
});

let now: Date | null = null;
const app = (name: string): BackendApp =>
  env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), clock: () => now ?? new Date() });

/** Tables de la base qui contiennent `needle` (recherche brute dans toutes les colonnes de toutes les lignes). */
function tablesWith(x: BackendApp, needle: string): string[] {
  const db = x.requireSession().db;
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
  return tables.filter((t) => db.all(`SELECT * FROM "${t}"`).some((row) => JSON.stringify(row).includes(needle)));
}

async function provider(a: BackendApp, providerId: string) {
  let c = await a.call('providers.create', { providerId, baseUrl: assistant.base.openai, model: 'modele-simule-a' });
  c = await a.call('providers.setKey', { id: c.id, key: KEY });
  await a.call('providers.test', { id: c.id });
  c = await a.call('providers.get', { id: c.id });
  return a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

/** Réunion, accord, audio importé, transcription, assistant activé. */
async function transcript(a: BackendApp, projectId: string) {
  const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(root, 'sources'), { recursive: true });
  const audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const engine = await provider(a, 'transcription-external');
  const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
  const t = await a.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: pv.fingerprint, consent: true });
  const config = await provider(a, 'openai');
  return { meetingId, rec, t, config };
}

async function extract(a: BackendApp, transcriptId: string, configId: string, repeat = false, outcome: 'proposed' | 'drafted' = 'proposed') {
  const input = { transcriptId, configId, targetTypeKey: 'action' };
  const ex = await a.call('recordings.previewExtraction', input);
  const r = await a.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint, ...(repeat ? { confirmRepeat: true } : {}) });
  expect(r.run.outcome).toBe(outcome);
  return r;
}

describe('citation d’enregistrement propre au poste (ADK9-6, K14-5)', () => {
  it('mode individuel : citation absente de proposals ; présente dans recording_excerpts', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const { rec, t, config } = await transcript(a, projectId);

    const solo = await extract(a, t.id, config.id);
    const withCitation = solo.proposals.find((p) => p.payload.title === 'Envoyer le compte rendu')!;
    expect(withCitation.sourceExcerpt).toMatch(new RegExp(`${UNSHARED_RECORDING_MENTION}$`));
    expect(withCitation.sourceExcerpt).not.toContain(CITATION);
    expect(tablesWith(a, CITATION)).toEqual(['recording_transcripts', 'recording_excerpts']);
    const db = a.requireSession().db;
    expect(db.all('SELECT proposal_id, excerpt, recording_id FROM recording_excerpts')).toEqual([{ proposal_id: withCitation.id, excerpt: CITATION, recording_id: rec.id }]);
    // Écran de l'auteur : la citation est rendue avec la transcription (lecture du poste).
    expect((await a.call('recordings.transcript', { id: t.id })).excerpts).toEqual([expect.objectContaining({ proposalId: withCitation.id, excerpt: CITATION })]);
  }, 60_000);
});

describe('migration recordings.0003_author_account (ADK9-4, anciennes lignes ; colonne retirée ensuite par 0014, D-460)', () => {
  const migration = recordingsMigrations.find((m) => m.id === 'recordings.0003_author_account')!;
  /** Base dans l'état d'avant 0003 (colonnes retirées depuis par 0014, D-460) : rejoue 0003 sur des lignes existantes. */
  const replay = (x: BackendApp) => {
    const db = x.requireSession().db;
    migration.up(db);
    return (table: string, id: string) => db.get<{ a: string | null }>(`SELECT created_by_account_id AS a FROM ${table} WHERE id = ?`, id)!.a;
  };
  const importAudio = async (a: BackendApp, meetingId: string, name: string) => {
    const audio = join(root, 'sources', name);
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(2048, name.length)]));
    return a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  };
  const meeting = async (a: BackendApp) => {
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
    mkdirSync(join(root, 'sources'), { recursive: true });
    await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
    await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    return meetingId;
  };

  it('poste jamais passé en équipe : anciennes lignes attribuées au profil du poste', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Responsable');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Solo' });
    const meetingId = await meeting(a);
    const r1 = await importAudio(a, meetingId, 'a.wav');
    const author = replay(a);
    expect(author('recordings', r1.id)).toBe(a.requireSession().actor.id);
  });
});

describe('citation : droit de lire la transcription, conservation, rendu (MC30-M-1, M-2, M-4)', () => {
  async function solo() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const ctx = await transcript(a, projectId);
    await extract(a, ctx.t.id, ctx.config.id);
    return { a, projectId, ...ctx };
  }

  it('MC30-M-1 : citation rendue par recordings.transcript seulement', async () => {
    const { a, meetingId, t } = await solo();
    // Résumés (réunion, liste) : jamais de citation, pour personne.
    expect(JSON.stringify(await a.call('recordings.meeting', { meetingId }))).not.toContain(CITATION);
    expect(JSON.stringify(await a.call('recordings.list', { meetingId }))).not.toContain(CITATION);
    expect((await a.call('recordings.transcript', { id: t.id })).excerpts.map((x) => x.excerpt)).toEqual([CITATION]);
  }, 60_000);

  it('MC30-M-2 : la conservation de la transcription (manuelle) retire ses citations ; l’écran ne les montre plus', async () => {
    const { a, t } = await solo();
    const db = a.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_excerpts')!.n).toBe(1);
    await a.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Essai' });
    now = new Date(Date.now() + 3 * 86_400_000);
    const p = await a.call('recordings.previewRetention', { kind: 'transcript' });
    await a.call('recordings.applyRetention', { kind: 'transcript', fingerprint: p.fingerprint });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_excerpts')!.n).toBe(0);
    expect(tablesWith(a, CITATION)).toEqual([]);
    const detail = await a.call('recordings.transcript', { id: t.id });
    expect(detail).toMatchObject({ text: '', deletedAt: expect.any(String), excerpts: [] });
  }, 60_000);

  it('MC30-M-2 : la conservation automatique (à l’ouverture) retire aussi les citations', async () => {
    const { a } = await solo();
    const db = () => a.requireSession().db;
    await a.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Essai' });
    const p = await a.call('recordings.previewRetention', { kind: 'transcript' });
    await a.call('recordings.setAutoRetention', { kind: 'transcript', enabled: true, fingerprint: p.fingerprint });
    const dir = a.requireSession().info.directory;
    await a.call('workspace.close');
    // Annoncée à l'écran, puis faite une semaine plus tard (D-1441).
    now = new Date(Date.now() + 3 * 86_400_000);
    await a.call('workspace.open', { directory: dir });
    await a.call('recordings.retentionNoticeShown');
    for (const days of [9, 10]) {
      await a.call('workspace.close');
      now = new Date(Date.now() + days * 86_400_000);
      await a.call('workspace.open', { directory: dir });
    }
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM recording_transcripts WHERE deleted_at IS NOT NULL")!.n).toBe(1);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_excerpts')!.n).toBe(0);
    expect(tablesWith(a, CITATION)).toEqual([]);
  }, 60_000);
});

describe('migration recordings.0005_old_excerpts (K14V-1) : citations anciennes copiées, proposals inchangée', () => {
  const migration = recordingsMigrations.find((m) => m.id === 'recordings.0005_old_excerpts')!;

  it('citation ancienne copiée une fois, migration rejouable sans effet, aucune écriture dans proposals', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Solo' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const { rec, t, config } = await transcript(a, projectId);
    const r = await extract(a, t.id, config.id);
    const old = r.proposals.find((p) => p.payload.title === 'Envoyer le compte rendu')!;
    const plain = r.proposals.find((p) => p.payload.title === 'Préparer le budget')!;
    const db = a.requireSession().db;
    // État d'avant 0004 : citation dans la proposition (forme ancienne), aucune ligne dans recording_excerpts.
    db.run('DELETE FROM recording_excerpts');
    db.run("UPDATE proposals SET source_excerpt = ? WHERE id = ?", `Assistant « Actions » (Simulé, modèle modele-simule-a) — « ${CITATION} »`, old.id);
    db.run("UPDATE proposals SET source_excerpt = 'Assistant « Actions » (Simulé, modèle modele-simule-a)' WHERE id = ?", plain.id);
    const proposalsBefore = JSON.stringify(db.all('SELECT * FROM proposals ORDER BY id'));
    // Aucune écriture dans proposals pendant la migration : déclencheurs qui l'interdisent.
    for (const op of ['INSERT', 'UPDATE', 'DELETE']) db.exec(`CREATE TEMP TRIGGER garde_${op.toLowerCase()} BEFORE ${op} ON proposals BEGIN SELECT RAISE(ABORT, 'écriture interdite dans proposals'); END;`);
    migration.up(db);
    migration.up(db);
    expect(db.all('SELECT proposal_id, excerpt, recording_id FROM recording_excerpts')).toEqual([{ proposal_id: old.id, excerpt: CITATION, recording_id: rec.id }]);
    expect(JSON.stringify(db.all('SELECT * FROM proposals ORDER BY id'))).toBe(proposalsBefore);
  }, 60_000);
});

describe('suites MC31 (0005, garde de transcript(), proposition hors enregistrement)', () => {
  const migration = recordingsMigrations.find((m) => m.id === 'recordings.0005_old_excerpts')!;
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Solo' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const ctx = await transcript(a, projectId);
    const r = await extract(a, ctx.t.id, ctx.config.id);
    const old = r.proposals.find((p) => p.payload.title === 'Envoyer le compte rendu')!;
    const db = a.requireSession().db;
    return { a, db, projectId, old, ...ctx };
  }

  it('MC31-M-2 : 0005 ne copie pas la citation d’une transcription vidée par la conservation', async () => {
    const { a, db, old, t } = await ready();
    db.run('DELETE FROM recording_excerpts');
    db.run('UPDATE proposals SET source_excerpt = ? WHERE id = ?', `Assistant « Actions » (Simulé, modèle modele-simule-a) — « ${CITATION} »`, old.id);
    db.run("UPDATE recording_transcripts SET text = '', segments = '[]', deleted_at = ?, deleted_by = 'essai' WHERE id = ?", new Date().toISOString(), t.id);
    migration.up(db);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_excerpts')!.n).toBe(0);
    // Recherche brute : la citation ancienne n'est que dans la proposition (traitée par la coordination, §9.1 point 13).
    expect(tablesWith(a, CITATION)).toEqual(['proposals']);
  }, 60_000);

  it('MC31-M-3 : transcript() ne rend aucune citation pour une transcription supprimée, même si une ligne subsiste', async () => {
    const { a, db, t } = await ready();
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_excerpts')!.n).toBe(1);
    db.run("UPDATE recording_transcripts SET text = '', segments = '[]', deleted_at = ?, deleted_by = 'essai' WHERE id = ?", new Date().toISOString(), t.id);
    expect((await a.call('recordings.transcript', { id: t.id })).excerpts).toEqual([]);
  }, 60_000);

  it('MC31-M-6 : proposition d’assistant hors enregistrement, citation de même forme : jamais copiée par 0005', async () => {
    const { a, db, projectId, config } = await ready();
    const input = { configId: config.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: `Compte rendu saisi à la main : ${CITATION}.` };
    const pv = await a.call('providers.preview', input);
    const run = await a.call('providers.run', { ...input, fingerprint: pv.fingerprint });
    const outside = run.proposals.find((p) => p.payload.title === 'Envoyer le compte rendu')!;
    expect(outside.sourceExcerpt).toContain(`« ${CITATION} »`);
    expect(outside.sourceExcerpt).toContain('Passage retrouvé');
    // Migration d’un ancien libellé, avec source hors enregistrement : ne pas dépendre du nouveau rendu SEC-005.
    db.run('UPDATE proposals SET source_excerpt = ? WHERE id = ?', `Assistant « Actions » (Simulé, modèle modele-simule-a) — « ${CITATION} »`, outside.id);
    db.run('DELETE FROM recording_excerpts');
    migration.up(db);
    expect(db.all<{ proposal_id: string }>('SELECT proposal_id FROM recording_excerpts').map((r) => r.proposal_id)).not.toContain(outside.id);
  }, 60_000);
});
