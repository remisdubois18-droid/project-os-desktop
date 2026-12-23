/**
 * C2 (UC-31) — le **vrai** moteur de transcription du poste (sherpa-onnx + Whisper « small » int8 + détecteur de parole),
 * joué par l'application assemblée sous Linux : aucun faux moteur, aucune variable d'essai. Sur un **silence** (texte vide
 * attendu) et, seulement si un outil de voix de synthèse est déjà présent, sur une courte phrase en français.
 *
 * CE N'EST PAS L'ESSAI RÉEL DU PROPRIÉTAIRE : voix de synthèse ou silence, Linux, aucun micro, aucun Windows, aucune vraie
 * réunion ; il ne dit rien de la qualité en français ni de la vitesse sur un poste de bureau.
 *
 * Se saute **en le disant** quand le dossier du moteur (`build/engine`) est absent ou incomplet : `node scripts/fetch-local-stt.mjs`
 * (environ 390 Mo) puis `node scripts/build.mjs`. Dans le conteneur de rédaction, le téléchargement des deux gros fichiers du
 * modèle était refusé par le mandataire (hôte `us.aws.cdn.hf.co`) : l'essai y est resté sauté, **jamais exécuté**.
 */
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const ENGINE = join(process.cwd(), 'build', 'engine');
const complete = [
  ...Object.values(LOCAL_STT_MODEL_FILES).map((f) => join(ENGINE, 'models', 'whisper-small', f)),
  join(ENGINE, 'vad', LOCAL_STT_VAD_FILE),
  join(process.cwd(), 'dist', 'stt-worker.js'),
].every((p) => existsSync(p));
test.skip(!complete, 'SAUTÉ : dossier du moteur (build/engine) absent ou incomplet, ou dist/stt-worker.js absent — `node scripts/fetch-local-stt.mjs` puis `node scripts/build.mjs` ; essai jamais exécuté dans ce conteneur');
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'SAUTÉ : exécutable installé, essai prévu pour les sources construites');

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Outil de voix de synthèse déjà présent (n'en installe aucun) : `espeak-ng` ou `espeak`. */
function synthesizer(): string | null {
  for (const tool of ['espeak-ng', 'espeak']) {
    try {
      execFileSync(tool, ['--version'], { stdio: 'ignore' });
      return tool;
    } catch {
      /* absent */
    }
  }
  return null;
}

test('vrai moteur : silence, puis courte phrase en français si une voix de synthèse est présente', async () => {
  test.setTimeout(10 * 60_000);
  const s = sandbox();
  const silence = join(s.root, 'silence.wav');
  writeFileSync(silence, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 3), LOCAL_STT_SAMPLE_RATE)));
  const tool = synthesizer();
  const speech = join(s.root, 'phrase.wav');
  if (tool) execFileSync(tool, ['-v', 'fr', '-w', speech, 'Bonjour à tous, la séance est ouverte.']);
  const { app, page } = await launch(s, { env: { POS_STT_ENGINE_DIR: ENGINE } });
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace moteur réel');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace moteur réel'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace moteur réel');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Méthode simple', methodKey: 'builtin.simple' });
  const m = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' })).meeting.id;
  await api(page, 'recordings.setNotice', { notice: { purpose: 'Essai du moteur.', controller: 'Direction', recipients: 'Équipe', contact: 'Camille Test', other: '' } });
  await api(page, 'recordings.recordConsent', { meetingId: m, decision: 'granted', participantsInformed: true });
  await api(page, 'recordings.setMeasure', { enabled: true });
  const files = [silence, ...(tool ? [speech] : [])];
  const results: string[] = [];
  for (const file of files) {
    const rec = await api<{ id: string }>(page, 'recordings.importAudio', { meetingId: m, sourcePath: file });
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Méthode simple' }).first().click();
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const card = page.locator(`[data-recording-panel="${m}"]`).locator(`[data-recording="${basename(file)}"]`);
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(card.locator('[data-transcript]').last()).toBeVisible({ timeout: 8 * 60_000 });
    const list = await api<{ id: string; transcripts: { id: string }[] }[]>(page, 'recordings.list', { meetingId: m });
    const detail = await api<{ text: string }>(page, 'recordings.transcript', { id: list.find((r) => r.id === rec.id)!.transcripts[0]!.id });
    results.push(`${basename(file)} : texte ${JSON.stringify(detail.text)}`);
  }
  const measures = await api<{ rows: unknown[]; medianRatio: number | null }>(page, 'recordings.measures', undefined);
  console.log(`Vrai moteur (Linux, voix de synthèse ou silence — pas l'essai réel) : ${results.join(' | ')} ; mesures : ${JSON.stringify(measures)}`);
  expect(measures.rows.length).toBe(files.length);
  await app.close();
});
