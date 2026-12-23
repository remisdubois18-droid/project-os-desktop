/**
 * D-334 (US-004, OPS-01) — installateur allégé : le moteur est livré **sans le modèle**. Parcours réel dans l'application
 * assemblée sous Linux, avec le **vrai** moteur (sherpa-onnx + Whisper « small » int8 + détecteur de parole) :
 *   1. le panneau Transcription dit « modèle à installer » et propose « Télécharger le modèle » ou « Copier depuis un dossier… » ;
 *   2. « Copier depuis un dossier… » (boîte de dialogue simulée : dossier `build/engine/models/whisper-small`) copie et
 *      contrôle les empreintes, puis le modèle est rangé dans le dossier des réglages du poste ;
 *   3. « Transcrire » produit un texte. Son : l'échantillon de voix humaine en anglais de l'archive officielle du modèle
 *      (`build/engine/dl/`, transcription de référence connue, taux d'erreur de mots borné) s'il est présent, sinon une
 *      courte phrase en voix de synthèse, sinon un silence.
 *
 * Le téléchargement lui-même (Hugging Face) n'est pas joué ici : hôte refusé dans le conteneur ; il est couvert par
 * `tests/integration/d334-modele-poste.test.ts` (faux réseau, mêmes contrôles). CE N'EST PAS L'ESSAI RÉEL DU PROPRIÉTAIRE
 * (Linux, aucun micro, aucun Windows).
 *
 * Se saute en le disant quand le modèle (`build/engine/models/whisper-small`) ou `dist/stt-worker.js` manque :
 * `node scripts/fetch-local-stt.mjs` puis `node scripts/build.mjs`.
 */
import { expect, test, type Page } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const BUILT = join(process.cwd(), 'build', 'engine');
const MODEL = join(BUILT, 'models', 'whisper-small');
const complete = [...Object.values(LOCAL_STT_MODEL_FILES).map((f) => join(MODEL, f)), join(BUILT, 'vad', LOCAL_STT_VAD_FILE), join(process.cwd(), 'dist', 'stt-worker.js')].every((p) => existsSync(p));
test.skip(!complete, 'SAUTÉ : modèle (build/engine/models/whisper-small) ou dist/stt-worker.js absent — `node scripts/fetch-local-stt.mjs` puis `node scripts/build.mjs`');
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'SAUTÉ : exécutable installé, essai prévu pour les sources construites');

const ARCHIVE = join(BUILT, 'dl', 'sherpa-onnx-whisper-small.tar.bz2');
const HUMAN_REF = 'After early nightfall the yellow lamps would light up here and there the squalid quarter of the brothels';

/** Taux d'erreur de mots (même calcul que `scripts/stt/mesure-transcription.mjs`, que Playwright ne sait pas charger). */
function wordErrorRate(reference: string, hypothesis: string): { wer: number } {
  const words = (t: string) => t.toLowerCase().replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}' -]+/gu, ' ').replace(/['-]/g, ' ').split(/\s+/).filter(Boolean);
  const ref = words(reference);
  const hyp = words(hypothesis);
  let prev = Array.from({ length: hyp.length + 1 }, (_, j) => j);
  for (let i = 1; i <= ref.length; i++) {
    const cur = [i];
    for (let j = 1; j <= hyp.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
    prev = cur;
  }
  return { wer: prev[hyp.length]! / Math.max(1, ref.length) };
}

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

/** Son de l'essai : voix humaine (archive officielle) si possible, sinon voix de synthèse, sinon silence. */
function sample(dir: string): { file: string; reference: string | null; language: string | null } {
  if (existsSync(ARCHIVE)) {
    const r = spawnSync('tar', ['-xjf', ARCHIVE, '-C', dir, 'sherpa-onnx-whisper-small/test_wavs/0.wav']);
    const wav = join(dir, 'sherpa-onnx-whisper-small', 'test_wavs', '0.wav');
    if (r.status === 0 && existsSync(wav)) {
      copyFileSync(wav, join(dir, 'voix-humaine.wav'));
      return { file: join(dir, 'voix-humaine.wav'), reference: HUMAN_REF, language: 'en' };
    }
  }
  for (const tool of ['espeak-ng', 'espeak']) {
    try {
      execFileSync(tool, ['-v', 'fr', '-w', join(dir, 'phrase.wav'), 'Bonjour à tous, la séance est ouverte.']);
      return { file: join(dir, 'phrase.wav'), reference: null, language: 'fr' };
    } catch {
      /* absent */
    }
  }
  writeFileSync(join(dir, 'silence.wav'), Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 3), LOCAL_STT_SAMPLE_RATE)));
  return { file: join(dir, 'silence.wav'), reference: null, language: null };
}

test('installateur allégé : modèle copié depuis un dossier au premier usage, puis vraie transcription', async () => {
  test.setTimeout(10 * 60_000);
  const s = sandbox();
  // Dossier moteur « livré » sans modèle, dans le dépôt (le moteur y trouve sherpa-onnx par les node_modules parents).
  const engine = join(process.cwd(), 'build', `engine-e2e-${process.pid}`);
  mkdirSync(join(engine, 'vad'), { recursive: true });
  copyFileSync(join(BUILT, 'vad', LOCAL_STT_VAD_FILE), join(engine, 'vad', LOCAL_STT_VAD_FILE));
  const saved = process.env.POS_STT_ENGINE_DIR;
  process.env.POS_STT_ENGINE_DIR = engine;
  const { file, reference, language } = sample(s.root);
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace modèle');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace modèle'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace modèle');
    expect(await api<{ state: string; modelBytes: number }>(page, 'providers.localEngine', undefined)).toMatchObject({ state: 'model_missing', modelBytes: 375485327 });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Méthode simple', methodKey: 'builtin.simple' });
    const m = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' })).meeting.id;
    await api(page, 'recordings.setNotice', { notice: { purpose: 'Essai du moteur.', controller: 'Direction', recipients: 'Équipe', contact: 'Camille Test', other: '' } });
    await api(page, 'recordings.recordConsent', { meetingId: m, decision: 'granted', participantsInformed: true });
    const rec = await api<{ id: string }>(page, 'recordings.importAudio', { meetingId: m, sourcePath: file });

    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Méthode simple' }).first().click();
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${m}"]`);
    const status = panel.locator('[data-engine-action="install_model"]').first();
    await expect(status).toContainText('modèle à installer');
    await expect(status).toContainText('environ 358 Mo');
    await expect(status.getByRole('button', { name: 'Télécharger le modèle' })).toBeVisible();

    // Boîte de dialogue simulée : le dossier du modèle préparé par fetch-local-stt (comme une clé USB).
    await app.evaluate(({ dialog }, p) => {
      (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
    }, MODEL);
    await status.getByRole('button', { name: 'Copier depuis un dossier…' }).click();
    // Fini : chaque état du moteur de la réunion (panneau et « Avant la séance ») se relit, plus aucun « modèle à installer ».
    await expect(panel.locator('[data-engine-action="install_model"]')).toHaveCount(0, { timeout: 3 * 60_000 });
    await expect(page.locator('[data-engine-action="install_model"]')).toHaveCount(0);
    await expect(panel.locator('[data-engine-action="prepare"]').first()).toContainText('à préparer');
    // Modèle rangé dans les réglages du poste, jamais dans l'espace ni dans le dossier moteur.
    expect(readdirSync(join(s.userData, 'transcription', 'whisper-small')).sort()).toEqual([...Object.values(LOCAL_STT_MODEL_FILES), 'modele-verifie.json'].sort());
    expect(existsSync(join(engine, 'models'))).toBe(false);

    if (language) {
      const combo = panel.locator(`[data-recording="${basename(file)}"]`).getByLabel('Langue de l’enregistrement');
      if (await combo.count()) await combo.selectOption(language).catch(() => undefined);
    }
    const card = panel.locator(`[data-recording="${basename(file)}"]`);
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(card.locator('[data-transcript]').last()).toBeVisible({ timeout: 8 * 60_000 });
    const list = await api<{ id: string; transcripts: { id: string }[] }[]>(page, 'recordings.list', { meetingId: m });
    const detail = await api<{ text: string }>(page, 'recordings.transcript', { id: list.find((r) => r.id === rec.id)!.transcripts[0]!.id });
    const wer = reference ? wordErrorRate(reference, detail.text) : null;
    console.log(`D-334, vrai moteur après copie du modèle : ${basename(file)} → ${JSON.stringify(detail.text)}${wer ? ` ; WER ${(wer.wer * 100).toFixed(1)} %` : ''}`);
    if (wer) expect(wer.wer).toBeLessThan(0.2);
    else if (basename(file) !== 'silence.wav') expect(detail.text.trim().length).toBeGreaterThan(0);
  } finally {
    await app.close();
    if (saved === undefined) delete process.env.POS_STT_ENGINE_DIR;
    else process.env.POS_STT_ENGINE_DIR = saved;
    rmSync(engine, { recursive: true, force: true });
  }
});
