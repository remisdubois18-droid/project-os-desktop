/**
 * IA-ANON, étape 4 (UC-31, UC-32, UC-41) — réunions : le texte envoyé à une IA en ligne pour « Réunion — résumé » et
 * « Réunion — actions » part sous étiquettes ; le résumé et les propositions d'actions sont retraduits sur le poste.
 * Même moyen d'essai « en ligne » que l'étape 1 (nom `*.localhost` résolu par l'essai vers le serveur simulé).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const KEY = 'sk-cle-factice-IAANON-0044';
const ONLINE_HOST = 'ia-en-ligne.localhost';
const PERSON = 'Mia Durand-Vasseur';
const OTHER = 'Octave Lemaitre';
const EMAIL = 'octave@structure.example';
const SPOKEN = `Bonjour à tous. ${PERSON} enverra le compte rendu à ${EMAIL} avant le 5 octobre. ${OTHER} prépare le budget révisé de 12 500 €, à rappeler au 04 65 71 55 00.`;
const SECRETS = [PERSON, 'Durand', OTHER, 'Lemaitre', EMAIL, '12 500', '04 65 71 55 00'];
const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let env: TestEnv;
let app: BackendApp;
let server: SimulatedAssistantServer;
let projectId: string;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY, transcript: SPOKEN });
  vi.stubGlobal('fetch', (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => realFetch(typeof input === 'string' ? input.replace(`//${ONLINE_HOST}:`, '//127.0.0.1:') : input, init));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await server.close();
});
beforeEach(async () => {
  server.requests.length = 0;
  server.set({ mode: 'ok', delayMs: 0, transcript: SPOKEN });
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'pret.hybride' })).id;
  await app.call('people.add', { name: PERSON });
  await app.call('people.add', { name: OTHER });
});
afterEach(() => env.cleanup());

const online = (base: string) => base.replace('//127.0.0.1:', `//${ONLINE_HOST}:`);
const chats = () => server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
const userText = (body: string) => (JSON.parse(body) as { messages: { content: string }[] }).messages[1]!.content;

async function connect(providerId: string, base: string, assistants?: string[]) {
  let c = await app.call('providers.create', { providerId, baseUrl: base, model: 'modele-simule-a', options: { allowInsecure: true } } as never);
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, ...(assistants ? { assistants } : {}) });
}

describe('« Réunion — actions »', () => {
  const input = (configId: string, text = SPOKEN) => ({ configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text });
  const replyActions = () =>
    server.set({
      reply: (text: string) =>
        JSON.stringify({
          actions: [
            { title: 'Envoyer le compte rendu à Courriel 1', assignee: 'Personne 1', due: '2026-10-05', excerpt: text.includes('Personne 1 enverra le compte rendu') ? 'Personne 1 enverra le compte rendu à Courriel 1' : 'TEXTE NON MASQUÉ REÇU' },
            { title: 'Préparer le budget révisé de Montant A', assignee: 'Personne 2', due: null, excerpt: null },
          ],
        }),
    });

  it('en ligne : le texte reçu est masqué et c’est celui de l’aperçu ; l’aperçu dit ce qui a été remplacé', async () => {
    const c = await connect('openai', online(server.base.openai), ['meeting-actions']);
    replyActions();
    const preview = await app.call('providers.preview', input(c.id));
    for (const secret of SECRETS) expect(preview.request.body, secret).not.toContain(secret);
    expect(preview.request.body).toContain('Personne 1 enverra le compte rendu à Courriel 1 avant le 5 octobre. Personne 2 prépare le budget révisé de Montant A, à rappeler au Téléphone 1.');
    expect(preview.dataSent.join(' ')).toContain('remplacé par des étiquettes');
    expect(preview.dataSent.join(' ')).toContain('2 personnes');
    const run = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(run.run.error ?? null).toBeNull();
    expect(chats().at(-1)!.body).toBe(preview.request.body);
    for (const r of chats()) for (const secret of SECRETS) expect(r.body, secret).not.toContain(secret);
  });

  it('en ligne : les propositions portent les vrais noms (titre, responsable), la citation est retraduite et acceptée', async () => {
    const c = await connect('openai', online(server.base.openai), ['meeting-actions']);
    replyActions();
    const preview = await app.call('providers.preview', input(c.id));
    const run = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(run.proposals).toHaveLength(2);
    const [first, second] = run.proposals;
    const flat = JSON.stringify(run.proposals);
    expect(flat).toContain(`Envoyer le compte rendu à ${EMAIL}`);
    expect(flat).toContain('Préparer le budget révisé de 12 500 €');
    expect(JSON.stringify(first)).toContain(PERSON);
    expect(JSON.stringify(second)).toContain(OTHER);
    expect(flat).toContain(`${PERSON} enverra le compte rendu à ${EMAIL}`);
    expect(flat).not.toContain('NON MASQUÉ');
    for (const label of ['Personne 1', 'Personne 2', 'Courriel 1', 'Montant A']) expect(flat, label).not.toContain(label);
    // Rien d'écrit sur le poste ne porte une étiquette : ni proposition, ni trace, ni historique.
    const db = app.requireSession().db;
    const stored = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .map((t) => JSON.stringify(db.all(`SELECT * FROM "${t.name}"`)))
      .join('\n');
    expect(stored).toContain(PERSON);
    for (const label of ['Personne 1', 'Personne 2', 'Courriel 1', 'Montant A', 'Téléphone 1']) expect(stored, label).not.toContain(label);
  });

  it('relance 1 (M6) — une étiquette que ce poste n’a pas posée : la proposition n’est pas créée, l’écran le dit, rien n’est écrit', async () => {
    const c = await connect('openai', online(server.base.openai), ['meeting-actions']);
    server.set({
      reply: () =>
        JSON.stringify({
          actions: [
            { title: 'Envoyer le compte rendu à Courriel 1', assignee: 'Personne 1', due: null, excerpt: null },
            { title: 'Relancer Personne 9 pour le devis', assignee: 'Personne 2', due: null, excerpt: null },
            { title: 'Préparer la salle', assignee: 'Personne 7', due: null, excerpt: null },
          ],
        }),
    });
    const preview = await app.call('providers.preview', input(c.id));
    const run = await app.call('providers.run', { ...input(c.id), fingerprint: preview.fingerprint });
    expect(run.proposals).toHaveLength(1);
    expect(JSON.stringify(run.proposals)).toContain(`Envoyer le compte rendu à ${EMAIL}`);
    const warnings = run.run.warnings.join(' | ');
    expect(warnings).toContain('« Personne 9 »');
    expect(warnings).toContain('« Personne 7 »');
    expect(warnings).toContain('n’a pas été créée');
    const db = app.requireSession().db;
    const stored = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'provider_runs'")
      .map((t) => JSON.stringify(db.all(`SELECT * FROM "${t.name}"`)))
      .join('\n');
    for (const label of ['Personne 9', 'Personne 7', 'Relancer', 'Préparer la salle']) expect(stored, label).not.toContain(label);
  });

  it('sur ce poste : le texte part tel quel, l’aperçu ne parle pas d’étiquettes', async () => {
    const c = await connect('openai', server.base.openai, ['meeting-actions']);
    const preview = await app.call('providers.preview', input(c.id));
    expect(preview.request.body).toContain(PERSON);
    expect(preview.dataSent.join(' ')).not.toContain('étiquettes');
  });

  it('un nom inscrit dans la liste des personnes depuis l’aperçu : envoi refusé, rien ne part', async () => {
    const c = await connect('openai', online(server.base.openai), ['meeting-actions']);
    const text = `${SPOKEN} Zoé Ferrand-Inconnue valide.`;
    const preview = await app.call('providers.preview', input(c.id, text));
    expect(preview.request.body).toContain('Zoé Ferrand-Inconnue');
    await app.call('people.add', { name: 'Zoé Ferrand-Inconnue' });
    const before = chats().length;
    await expect(app.call('providers.run', { ...input(c.id, text), fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(chats().length).toBe(before);
  });
});

describe('« Réunion — résumé »', () => {
  async function meetingWithTranscript() {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-10-01' })).meeting.id;
    mkdirSync(join(env.root, 'sources'), { recursive: true });
    const audio = join(env.root, 'sources', 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    await app.call('recordings.setNotice', { notice: NOTICE });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    // Transcription par un moteur à une adresse de ce poste : la voix ne sort pas dans cet essai.
    const engine = await connect('transcription-external', server.base.openai);
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
    return meetingId;
  }
  const input = (configId: string, meetingId: string) => ({ configId, assistant: 'meeting-summary' as const, task: 'meeting.summary' as const, projectId, meetingId });

  it('en ligne : la transcription part sous étiquettes, le corps reçu est celui de l’aperçu, le résumé affiché porte les vrais noms et n’est pas gardé', async () => {
    const meetingId = await meetingWithTranscript();
    const c = await connect('openai', online(server.base.openai), ['meeting-summary']);
    server.set({ reply: () => 'Ce qui a été dit\nPersonne 1 enverra le compte rendu à Courriel 1.\n\nPropositions faites\nPersonne 2 prépare Montant A.\n\nÀ vérifier\nRien.' });
    const preview = await app.call('providers.askPreview', input(c.id, meetingId));
    const sent = userText(preview.request.body);
    expect(sent).toContain('Personne 1 enverra le compte rendu à Courriel 1 avant le 5 octobre. Personne 2 prépare le budget révisé de Montant A, à rappeler au Téléphone 1.');
    for (const secret of SECRETS) expect(preview.request.body, secret).not.toContain(secret);
    expect(preview.request.body.match(/<donnees-[0-9a-f]+>/g)).toHaveLength(1);
    expect(preview.notices.join(' ')).toContain('remplacé par des étiquettes');
    const result = await app.call('providers.ask', { ...input(c.id, meetingId), fingerprint: preview.fingerprint });
    expect(result.error).toBeNull();
    expect(chats().at(-1)!.body).toBe(preview.request.body);
    expect(result.answer!.text).toBe(`Ce qui a été dit\n${PERSON} enverra le compte rendu à ${EMAIL}.\n\nPropositions faites\n${OTHER} prépare 12 500 €.\n\nÀ vérifier\nRien.`);
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM provider_answers')!.n).toBe(0);
  });

  it('sur ce poste : la transcription part telle quelle', async () => {
    const meetingId = await meetingWithTranscript();
    const c = await connect('openai', server.base.openai, ['meeting-summary']);
    const preview = await app.call('providers.askPreview', input(c.id, meetingId));
    expect(userText(preview.request.body)).toContain(PERSON);
    expect(preview.notices.join(' ')).not.toContain('étiquettes');
  });
});
