/**
 * FIN-B2 (D-214) — UC-31, transcription par un moteur **externe** (serveur simulé local, aucun réseau extérieur) dans
 * l'application assemblée, avec un vrai coffre applicatif (poste sans trousseau : `PROJECT_OS_NO_KEYRING`) : clé au coffre,
 * connexion testée puis activée après accord, aperçu sans envoi, **accord d'envoi distinct** (`consent: true` et empreinte
 * de l'aperçu), transcription, texte conservé, extraction d'actions en propositions validées par une personne, puis **plus
 * aucun envoi** après le retrait de l'accord d'enregistrement ; la clé ne part que vers son origine. Le moteur local
 * (faux travailleur) reste joué par `local-stt.spec.ts` et `c2-transcription.spec.ts`. Aucun vrai moteur, micro ni compte.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { DEFAULT_TRANSCRIPT, startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox } from './app';
import { call, ok, refused } from './helpers/fin-b2-api';

interface Config { id: string; rev: number; enabled: boolean; hasKey: boolean }
interface Preview { fingerprint: string; dataSent: string[]; config: { destination: string; sendsOutside: boolean } }
interface Transcript { id: string; text: string; version: number }
const KEY = 'sk-fin-b2-cle-secrete-0123456789';

test('UC-31 moteur externe : clé au coffre, accord distinct, transcription, extraction, aucun envoi après retrait', async () => {
  test.setTimeout(180_000);
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_NO_KEYRING ignoré en empaqueté (CH-88) : essai joué sur les sources construites');
  const server = await startSimulatedAssistantServer();
  const other = await startSimulatedAssistantServer();
  const s = sandbox();
  let { app, page } = await launch(s, { noKeyring: true });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Transcription externe');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Externe'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Transcription externe');
    const project = await ok<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await ok<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await ok(page, 'recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet et moteur de transcription externe', contact: 'Camille Test', other: '' } });
    const wavPath = join(s.root, 'audio');
    mkdirSync(wavPath, { recursive: true });
    const wav = join(wavPath, 'comite.wav');
    writeFileSync(wav, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 2), LOCAL_STT_SAMPLE_RATE)));

    // Sans accord d'enregistrement : aucun fichier n'est importé.
    await refused(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: wav });
    await ok(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    const rec = await ok<{ id: string }>(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: wav });

    // Coffre applicatif (poste sans trousseau), puis connexion externe : clé au coffre, jamais montrée.
    await ok(page, 'vault.create', { password: 'mot-de-passe-coffre-fin-b2' });
    const cfg0 = await ok<Config>(page, 'providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    const cfg1 = await ok<{ rev: number }>(page, 'providers.setKey', { id: cfg0.id, key: KEY }).then(() => ok<Config>(page, 'providers.get', { id: cfg0.id }));
    expect(cfg1.hasKey).toBe(true);
    expect(JSON.stringify(cfg1)).not.toContain(KEY);
    // Pas activée : ni aperçu ni envoi ; rien n'est parti.
    await refused(page, 'recordings.previewSend', { recordingId: rec.id, configId: cfg1.id });
    expect(server.uploads).toHaveLength(0);
    await ok(page, 'providers.test', { id: cfg1.id });
    const tested = await ok<Config>(page, 'providers.get', { id: cfg1.id });
    const cfg = await ok<Config>(page, 'providers.enable', { id: tested.id, rev: tested.rev, consent: true });
    expect(cfg.enabled).toBe(true);
    expect(server.uploads).toHaveLength(0); // le test de connexion n'envoie jamais l'audio de l'utilisateur

    // Aperçu : destination hors du poste dite, aucun octet d'audio parti ; accord d'envoi distinct exigé.
    const preview = await ok<Preview>(page, 'recordings.previewSend', { recordingId: rec.id, configId: cfg.id });
    expect(server.uploads).toHaveLength(0);
    await refused(page, 'recordings.transcribe', { recordingId: rec.id, configId: cfg.id, fingerprint: preview.fingerprint, consent: false });
    await refused(page, 'recordings.transcribe', { recordingId: rec.id, configId: cfg.id, fingerprint: `${preview.fingerprint}0`, consent: true });
    expect(server.uploads).toHaveLength(0);

    // Envoi confirmé : l'audio part une fois, vers l'origine de la connexion, avec sa clé ; le texte est conservé.
    const done = await call<Transcript>(page, 'recordings.transcribe', { recordingId: rec.id, configId: cfg.id, fingerprint: preview.fingerprint, consent: true });
    expect(done.ok, done.message).toBe(true);
    expect(done.data!.text).toBe(DEFAULT_TRANSCRIPT);
    expect(server.uploads).toHaveLength(1);
    expect(server.uploads[0]).toMatchObject({ model: 'modele-simule-a', fileName: expect.stringContaining('comite') });
    const audioRequest = server.requests.find((r) => r.path.endsWith('/audio/transcriptions'))!;
    expect(String(audioRequest.headers.authorization)).toContain(KEY);
    expect(JSON.stringify(done)).not.toContain(KEY);
    const stored = await ok<Transcript>(page, 'recordings.transcript', { id: done.data!.id });
    expect(stored.text).toBe(DEFAULT_TRANSCRIPT);

    // Extraction d'actions par l'assistant (simulé) : propositions seulement, source reliée à la réunion, validation humaine.
    const asst0 = await ok<Config>(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'modele-simule-a' });
    await ok(page, 'providers.test', { id: asst0.id });
    const asstT = await ok<Config>(page, 'providers.get', { id: asst0.id });
    const asst = await ok<Config>(page, 'providers.enable', { id: asstT.id, rev: asstT.rev, consent: true, assistants: ['meeting-actions'] });
    const ext = await ok<{ assistant: { fingerprint: string } }>(page, 'recordings.previewExtraction', { transcriptId: done.data!.id, configId: asst.id, targetTypeKey: 'action' });
    const proposals = await call<{ proposals?: unknown[]; proposalIds?: string[] }>(page, 'recordings.extractActions', { transcriptId: done.data!.id, configId: asst.id, targetTypeKey: 'action', fingerprint: ext.assistant.fingerprint });
    expect(proposals.ok, proposals.message).toBe(true);
    expect((await ok<{ title: string }[]>(page, 'items.list', { projectId: project.id })).map((i) => i.title)).not.toContain('Envoyer le compte rendu aux participants');

    // Retrait de l'accord d'enregistrement : plus d'envoi, plus d'extraction, plus d'import ; rien d'autre ne part.
    const uploads = server.uploads.length;
    const requests = server.requests.length;
    await ok(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'withdrawn', participantsInformed: true });
    const p2 = await call<Preview>(page, 'recordings.previewSend', { recordingId: rec.id, configId: cfg.id });
    if (p2.ok) await refused(page, 'recordings.transcribe', { recordingId: rec.id, configId: cfg.id, fingerprint: p2.data!.fingerprint, consent: true });
    await refused(page, 'recordings.extractActions', { transcriptId: done.data!.id, configId: asst.id, targetTypeKey: 'action', fingerprint: ext.assistant.fingerprint, confirmRepeat: true });
    await refused(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: wav });
    expect(server.uploads).toHaveLength(uploads);
    expect(server.requests).toHaveLength(requests);

    // La clé ne suit jamais un changement d'adresse : vers un autre serveur, elle n'est pas envoyée.
    const current = await ok<Config>(page, 'providers.get', { id: cfg.id });
    const moved = await ok<Config>(page, 'providers.update', { id: current.id, rev: current.rev, baseUrl: other.base.openai });
    expect(moved.enabled).toBe(false);
    // L'origine change : la clé est effacée du coffre (jamais reportée sur un autre hôte ou port).
    expect(moved.hasKey).toBe(false);
    await call(page, 'providers.test', { id: moved.id });
    expect(other.requests.filter((r) => JSON.stringify(r.headers).includes(KEY))).toEqual([]);
    expect(other.uploads).toHaveLength(0);

    // Relance : le texte transcrit est conservé, aucun nouvel envoi n'est parti.
    await app.close();
    ({ app, page } = await launch(s, { noKeyring: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Transcription externe');
    expect((await ok<Transcript>(page, 'recordings.transcript', { id: done.data!.id })).text).toBe(DEFAULT_TRANSCRIPT);
    expect(server.uploads).toHaveLength(uploads);
  } finally {
    await app.close().catch(() => undefined);
    await server.close();
    await other.close();
  }
});
