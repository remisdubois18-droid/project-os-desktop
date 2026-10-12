/**
 * Chantier M, K-14 étape 0 (LIV-20261002-1000-M) :
 * - ADK9-6, point (h) : dans tous les modes, la citation d'une action extraite d'une transcription est rangée dans
 *   `recording_excerpts` (propre au poste) ; la proposition ne porte que la mention « issue d'un enregistrement non
 *   partagé ». Recherche du texte brut de la citation : absent de `proposals`, de `sync_ops`, du point et du poste qui
 *   rejoint (extraction en mode individuel avant l'état initial, puis en mode équipe) ; présent seulement dans la transcription et `recording_excerpts` (tables locales).
 * - ADK9-4, point (f) : migration `recordings.0003_author_account` (anciennes lignes, règle prudente) et compte auteur
 *   rempli à chaque création.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { recordingsMigrations } from '../../src/backend/modules/recordings/migrations';
import { resolveRecordingsAccessTarget } from '../../src/backend/modules/recordings/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { UNSHARED_RECORDING_MENTION } from '../../src/core/contracts/api/recordingShares';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KEY = 'sk-cle-SIMULEE-QXZW-0099';
/** Citation reconnaissable, rendue par l'assistant simulé comme passage justificatif de l'action. */
const CITATION = 'CITATION-PRIVEE-du-comite-0042 Alice enverra le compte rendu';

let assistant: SimulatedAssistantServer;
let env: TestEnv;
let root: string;
const servers: Server[] = [];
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
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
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

describe('citation d’enregistrement propre au poste dans tous les modes (ADK9-6, K14-5)', () => {
  it('mode individuel puis équipe : citation absente de proposals, sync_ops, du point et du second poste ; présente dans recording_excerpts', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const { rec, t, config } = await transcript(a, projectId);

    // 1. Mode individuel : extraction.
    const solo = await extract(a, t.id, config.id);
    const withCitation = solo.proposals.find((p) => p.payload.title === 'Envoyer le compte rendu')!;
    expect(withCitation.sourceExcerpt).toMatch(new RegExp(`${UNSHARED_RECORDING_MENTION}$`));
    expect(withCitation.sourceExcerpt).not.toContain(CITATION);
    expect(tablesWith(a, CITATION)).toEqual(['recording_transcripts', 'recording_excerpts']);
    const db = a.requireSession().db;
    expect(db.all('SELECT proposal_id, excerpt, recording_id FROM recording_excerpts')).toEqual([{ proposal_id: withCitation.id, excerpt: CITATION, recording_id: rec.id }]);
    // Écran de l'auteur : la citation est rendue avec la transcription (lecture du poste).
    expect((await a.call('recordings.transcript', { id: t.id })).excerpts).toEqual([expect.objectContaining({ proposalId: withCitation.id, excerpt: CITATION })]);

    // 2. Passage en équipe, état initial, point, poste A inscrit, poste B rejoint.
    const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const role = await a.call('access.createRole', { name: 'Lecture et écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
    server.keepAliveTimeout = 120_000;
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('Poste-de-Lou');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });

    // La proposition de l'extraction individuelle est partie avec l'état initial (point et B) : sans la citation.
    for (const [who, x] of [['point', p], ['poste B', b]] as const) {
      expect(x.requireSession().db.get<{ source_excerpt: string }>('SELECT source_excerpt FROM proposals WHERE id = ?', withCitation.id)?.source_excerpt, who).toMatch(new RegExp(`${UNSHARED_RECORDING_MENTION}$`));
    }

    // 3. Mode équipe (EC-54) : nouvelle extraction sur A (confirmée) — brouillons présentés, **pas** de proposition
    // créée ; publication par l'appel capté `recordingShares.publishProposals` (identifiants des brouillons imposés),
    // acceptation des deux propositions, puis synchronisation des deux postes.
    const team = await extract(a, t.id, config.id, true, 'drafted');
    expect(team.proposals).toEqual([]);
    expect(team.drafts.map((d) => d.title)).toEqual(['Envoyer le compte rendu', 'Préparer le budget']);
    expect(await a.call('proposals.list', { projectId, sourceKind: 'ai' })).toHaveLength(2); // celles du mode individuel seulement
    const extraction = (await a.call('recordings.transcript', { id: t.id })).extractions.find((x) => x.state === 'to_publish')!;
    expect(extraction.drafts.map((d) => [d.title, d.targetTypeKey])).toEqual([
      ['Envoyer le compte rendu', 'action'],
      ['Préparer le budget', 'action'],
    ]);
    const publishParams = () => ({
      extractionId: extraction.id,
      projectId,
      proposals: extraction.drafts.map((d) => ({ proposalId: d.proposalId, targetTypeKey: d.targetTypeKey, payload: { title: d.title, fields: d.fields } })),
    });
    const published = await a.call('recordingShares.publishProposals', publishParams());
    expect(published.proposals).toHaveLength(2);
    const teamProposal = published.proposals.find((x) => x.payload.title === 'Envoyer le compte rendu')!;
    // ADK9-12 : sourceKind 'ai', sourceId null (la réunion n'est pas répliquée) ; mention à la place de la citation.
    expect(teamProposal.sourceKind).toBe('ai');
    expect(teamProposal.sourceId).toBeNull();
    expect(teamProposal.sourceExcerpt).toContain(UNSHARED_RECORDING_MENTION);
    expect(teamProposal.sourceExcerpt).not.toContain(CITATION);
    // Une seconde publication de la même extraction : refusée (déjà publiée), aucune proposition en double.
    await expect(a.call('recordingShares.publishProposals', publishParams())).rejects.toMatchObject({ code: 'CONFLICT', details: expect.objectContaining({ cause: 'already_published' }) });
    await a.call('proposals.accept', { id: withCitation.id });
    await a.call('proposals.accept', { id: teamProposal.id });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    // Recherche brute de la citation.
    expect(tablesWith(a, CITATION), 'poste A').toEqual(['recording_transcripts', 'recording_excerpts']);
    expect(db.all('SELECT proposal_id FROM recording_excerpts ORDER BY created_at').map((r) => (r as { proposal_id: string }).proposal_id)).toEqual([withCitation.id, teamProposal.id]);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n, 'opérations captées sur A').toBeGreaterThan(0);
    expect(db.all("SELECT * FROM sync_ops").some((r) => JSON.stringify(r).includes(CITATION)), 'sync_ops de A').toBe(false);
    expect(tablesWith(p, CITATION), 'point').toEqual([]);
    expect(tablesWith(b, CITATION), 'poste B').toEqual([]);
    // L'acceptation de la proposition partie avec l'état initial est arrivée sur B.
    expect(b.requireSession().db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', withCitation.id)!.status, 'acceptation répliquée').toBe('accepted');
    // La proposition publiée en mode équipe est arrivée sur B : même identifiant (imposé), mention, jamais la citation.
    const onB = b.requireSession().db.get<{ status: string; source_kind: string; source_id: string | null; source_excerpt: string }>('SELECT status, source_kind, source_id, source_excerpt FROM proposals WHERE id = ?', teamProposal.id)!;
    expect(onB, 'publication répliquée sur B').toMatchObject({ status: 'accepted', source_kind: 'ai', source_id: null });
    expect(onB.source_excerpt).toContain(UNSHARED_RECORDING_MENTION);
    // Brouillon propre au poste : la ligne d'extraction n'existe que sur A.
    expect(b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_extractions')!.n, 'extractions propres au poste').toBe(0);
    // Compte auteur des enregistrements et transcriptions (ADK9-4) : rempli à la création.
    expect(db.get<{ created_by_account_id: string }>('SELECT created_by_account_id FROM recordings WHERE id = ?', rec.id)!.created_by_account_id).toBe(camilleId);
    expect(db.get<{ created_by_account_id: string }>('SELECT created_by_account_id FROM recording_transcripts WHERE id = ?', t.id)!.created_by_account_id).toBe(camilleId);
  }, 60_000);
});

describe('migration recordings.0003_author_account (ADK9-4, anciennes lignes)', () => {
  const migration = recordingsMigrations.find((m) => m.id === 'recordings.0003_author_account')!;
  /** Remet la base dans l'état d'avant 0003 (colonnes retirées), puis rejoue 0003. */
  const replay = (x: BackendApp) => {
    const db = x.requireSession().db;
    db.exec('ALTER TABLE recordings DROP COLUMN created_by_account_id; ALTER TABLE recording_transcripts DROP COLUMN created_by_account_id;');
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

  it('poste passé en équipe : avant → profil ; après → nom de compte unique ; homonyme ou nom inconnu → auteur inconnu', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Responsable');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const meetingId = await meeting(a);
    const profileId = a.requireSession().actor.id;
    const before = await importAudio(a, meetingId, 'avant.wav');
    await a.call('access.enableTeam', { confirm: true });
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const db = a.requireSession().db;
    // Homonymes (comptes créés autrement, par exemple avant une règle d'unicité) : nom ambigu.
    for (const id of ['max-1', 'max-2']) {
      db.run("INSERT INTO access_accounts (id, name, active, note, created_at, created_by, updated_at, updated_by) VALUES (?, 'Max', 1, '', ?, 'essai', ?, 'essai')", id, new Date().toISOString(), new Date().toISOString());
    }
    const byLou = await importAudio(a, meetingId, 'lou.wav');
    const byMax = await importAudio(a, meetingId, 'max.wav');
    const byGhost = await importAudio(a, meetingId, 'inconnu.wav');
    const enabledAt = db.get<{ value: string }>("SELECT value FROM access_settings WHERE key = 'enabled_at'")!.value;
    // Avant le passage en équipe : nom d'auteur d'alors (profil renommé depuis) ; seul le profil compte.
    db.run("UPDATE recordings SET created_at = ?, created_by = 'Ancien nom du profil' WHERE id = ?", '2026-01-01T00:00:00.000Z', before.id);
    db.run("UPDATE recordings SET created_by = 'lou' WHERE id = ?", byLou.id);
    db.run("UPDATE recordings SET created_by = 'Max' WHERE id = ?", byMax.id);
    db.run("UPDATE recordings SET created_by = 'Personne' WHERE id = ?", byGhost.id);
    // Transcription ancienne (ligne écrite directement : mêmes règles que les enregistrements).
    const consentId = db.get<{ consent_id: string }>('SELECT consent_id FROM recordings WHERE id = ?', byLou.id)!.consent_id;
    const insertTranscript = (id: string, at: string, by: string) =>
      db.run(
        `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by)
         SELECT ?, id, meeting_id, project_id, 1, 'texte', '[]', 'fr', 'Moteur', 'm', 'ici', ?, 'x', 5, ?, ? FROM recordings WHERE id = ?`,
        id, consentId, at, by, byLou.id,
      );
    insertTranscript('tr-avant', '2026-01-01T00:00:00.000Z', 'Ancien nom du profil');
    insertTranscript('tr-lou', new Date(Date.parse(enabledAt) + 1000).toISOString(), 'Lou');
    insertTranscript('tr-max', new Date(Date.parse(enabledAt) + 1000).toISOString(), 'Max');
    const author = replay(a);
    expect(author('recordings', before.id)).toBe(profileId);
    expect(author('recordings', byLou.id)).toBe(lou.id);
    expect(author('recordings', byMax.id)).toBeNull();
    expect(author('recordings', byGhost.id)).toBeNull();
    expect(author('recording_transcripts', 'tr-avant')).toBe(profileId);
    expect(author('recording_transcripts', 'tr-lou')).toBe(lou.id);
    expect(author('recording_transcripts', 'tr-max')).toBeNull();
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

  it('MC30-M-1 : citation rendue par recordings.transcript seulement ; un compte qui a recordings.meeting sans « Lire une transcription » ne la voit pas', async () => {
    const { a, meetingId, t } = await solo();
    // Résumés (réunion, liste) : jamais de citation, pour personne.
    expect(JSON.stringify(await a.call('recordings.meeting', { meetingId }))).not.toContain(CITATION);
    expect(JSON.stringify(await a.call('recordings.list', { meetingId }))).not.toContain(CITATION);
    expect((await a.call('recordings.transcript', { id: t.id })).excerpts.map((x) => x.excerpt)).toEqual([CITATION]);
    // Mode équipe : Max lit la réunion et ses enregistrements, pas la transcription.
    const owner = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const max = await a.call('access.createAccount', { name: 'Max' });
    const role = await a.call('access.createRole', {
      name: 'Réunion seulement',
      permissions: ['recordings.meeting', 'recordings.list', 'meetings.get', 'projects.get', 'items.get'].map((method) => ({ grant: { kind: 'capability' as const, method }, scope: { kind: 'workspace' as const } })),
    });
    await a.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: max.id });
    const seen = await a.call('recordings.meeting', { meetingId });
    expect(seen.recordings.length).toBe(1);
    expect(JSON.stringify(seen)).not.toContain(CITATION);
    await expect(a.call('recordings.transcript', { id: t.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await a.call('access.selectAccount', { accountId: owner.id });
    expect((await a.call('recordings.transcript', { id: t.id })).excerpts).toHaveLength(1);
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
    now = new Date(Date.now() + 3 * 86_400_000);
    await a.call('workspace.open', { directory: dir });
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

describe('suites MC31 (0005, garde de transcript(), proposition hors enregistrement, cible d’accès du partage)', () => {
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

  it('MC31-K14C-9, MC32-M-8 : cible d’accès des méthodes recordingShares.* (ligne répliquée, enregistrement ; ni grantId ni projectId)', async () => {
    const { a, db, projectId, rec } = await ready();
    const s = a.requireSession();
    const other = (await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' })).id;
    const now = new Date().toISOString();
    db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES ('sh-1', ?, 'transcript', 'acc', ?, 10, 'active', ?, 'acc', 0, ?, 1, 'future', 'auth-1', ?)", other, 'a'.repeat(64), now, rec.id, now);
    db.run("INSERT INTO recording_share_grants (id, recording_id, meeting_id, project_id, requested_by_account_id, requested_at, state) VALUES ('gr-1', ?, ?, ?, 'acc', ?, 'pending')", rec.id, rec.meetingId, other, now);
    const target = (method: string, params: unknown) => resolveRecordingsAccessTarget({ method, params }, s);
    expect(target('recordingShares.stop', { shareId: 'sh-1' })).toEqual({ projectId: other });
    // Branches retirées (MC32-M-8) : jamais atteintes par le dispatcher (administration ; règle `project()`).
    expect(target('recordingShares.decideGrant', { grantId: 'gr-1', accepted: true })).toBeUndefined();
    expect(target('recordingShares.requestGrant', { projectId: other })).toBeUndefined();
    expect(target('recordingShares.preview', { recordingId: rec.id })).toEqual({ projectId });
    expect(target('recordingShares.stop', { shareId: 'inconnu' })).toBeUndefined();
    expect(target('recordingShares.authorization', undefined)).toBeUndefined();
  }, 60_000);
});
