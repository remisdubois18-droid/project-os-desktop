/**
 * FIN-B2 (D-214) — UC-31, moteur **local** embarqué avec le **faux travailleur** existant : la règle d'accord. L'accord
 * d'enregistrement retiré, « Transcrire » ne produit aucun texte (le travailleur n'est pas lancé pour une transcription
 * refusée) ; l'accord redonné, la transcription se fait sur ce poste, sans aucune requête réseau. Le parcours nominal est
 * joué par `local-stt.spec.ts` et `c2-transcription.spec.ts`. Le vrai moteur (français, vrai micro) ne se juge pas ici :
 * il demande un poste Windows représentatif (R-34, M-8, demande au propriétaire).
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox } from './app';
import { ok } from './helpers/fin-b2-api';

test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');

test('UC-31 moteur local factice : accord retiré → aucun texte ; accord redonné → transcription sur ce poste', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE)));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Local');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Local'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Local');
    const project = await ok<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
    const { meeting } = await ok<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' });
    await ok(page, 'recordings.setNotice', { notice: { purpose: 'CR du comité.', controller: 'Direction', recipients: 'Membres', contact: 'c@x.invalid', other: '' } });
    await ok(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    const rec = await ok<{ id: string }>(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
    // Moteur du poste : contrôlé, activé après accord « sur ce poste ».
    const cfg0 = await ok<{ id: string; sendsOutside: boolean; destination: string }>(page, 'providers.create', { providerId: 'transcription-local' });
    expect(cfg0.sendsOutside).toBe(false);
    await ok(page, 'providers.test', { id: cfg0.id });
    const cfgT = await ok<{ id: string; rev: number }>(page, 'providers.get', { id: cfg0.id });
    await ok(page, 'providers.enable', { id: cfgT.id, rev: cfgT.rev, consent: true });

    // Accord d'enregistrement retiré : « Transcrire » refuse, aucun texte n'existe.
    await ok(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'withdrawn', participantsInformed: true });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Enregistrements', exact: true }).click();
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    const card = page.locator('[data-recording="comite.wav"]');
    await expect(card).toBeVisible();
    // « Transcrire » : le son est préparé par l'écran puis l'envoi est refusé pour la raison de l'accord (pas pour une autre).
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: /accord d’enregistrement/ })).toBeVisible({ timeout: 30_000 });
    await expect(card.locator('[data-transcript]')).toHaveCount(0);

    // Accord redonné : la transcription se fait, sur ce poste.
    await ok(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await page.reload();
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Enregistrements', exact: true }).click();
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    await page.locator('[data-recording="comite.wav"]').getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(page.locator('[data-recording="comite.wav"] [data-transcript="1"] .recordings-text')).toContainText('transcription locale simulée', { timeout: 60_000 });
  } finally {
    await app.close();
    if (saved.dir === undefined) delete process.env.POS_STT_ENGINE_DIR;
    else process.env.POS_STT_ENGINE_DIR = saved.dir;
    if (saved.worker === undefined) delete process.env.POS_STT_WORKER;
    else process.env.POS_STT_WORKER = saved.worker;
  }
});
