/**
 * Chantier T (R-34) — parcours réel du moteur de transcription local dans l'application assemblée, avec un
 * **processus de travail factice** (`tests/helpers/stt-worker-stub.cjs`, fichiers de modèle factices dans un dossier
 * moteur du bac à sable) : catalogue → contrôle du moteur sans réseau → activation consentie (données « sur ce poste ») →
 * transcription d'un enregistrement en un geste (le son est préparé par l'écran, aucune donnée ne part) →
 * transcription persistée et affichée. Le chemin court du panneau de la réunion est dans `c2-transcription.spec.ts`. Le moteur réel (sherpa-onnx + Whisper small int8) est vérifié à part.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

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

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

// CH-88 : `POS_STT_ENGINE_DIR` et `POS_STT_WORKER` sont des aiguillages de développement ignorés en empaqueté
// (SEC-A-1) : le banc factice ne peut pas être injecté — l'exécutable utilise toujours `resources\engine`. Le
// parcours du moteur réel embarqué reste à éprouver séparément ; ici le test reste réservé au développement.
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');

test('transcription locale : contrôle du moteur sans réseau, activation consentie, transcription en un geste, résultat affiché', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace de travail local');
  // Dossier moteur factice et processus de travail factice, vus par l'application lancée (variables d'environnement).
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  // Fichier audio réel décodable (WAV PCM 16 bits mono, 1 s de silence).
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE)));
  try {
    const { app, page } = await launch(s);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace de travail local');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de travail local');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' });
    await api(page, 'recordings.setNotice', { notice: { purpose: 'CR du comité.', controller: 'Direction', recipients: 'Membres', contact: 'c@x.invalid', other: '' } });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });

    // 1. Fournisseurs : le moteur embarqué est configurable ; son réglage n'a ni adresse ni clé.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Services d’IA');
    const row = page.locator('[data-provider="transcription-local"]');
    await expect(row.locator('.badge')).toHaveText('Testé (tests automatisés du dépôt)');
    await row.getByRole('button', { name: 'Configurer…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Moteur inclus');
    await expect(dialog).toContainText('aucune donnée ne quitte le poste');
    await expect(dialog.getByLabel('Adresse du point d’accès')).toHaveCount(0);
    await expect(dialog).not.toContainText(/sherpa|auto-test|inférence|embarqué/i);
    await shot(page, 'c2-11-dialogue-moteur');
    // 2. Contrôle du moteur (aucun réseau) : étapes du moteur, puis activation après accord « sur ce poste ».
    await dialog.getByRole('button', { name: 'Vérifier le moteur' }).click();
    await expect(dialog.locator('[data-test-ok="oui"]')).toContainText('Test réussi', { timeout: 60_000 });
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const configRow = page.locator('tr[data-provider-config]').filter({ hasText: 'Transcription sur ce poste' });
    await expect(configRow).toContainText('ce poste');
    await configRow.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    await expect(consent).toContainText('aucune donnée ne quitte le poste');
    await consent.getByLabel('J’accepte ce traitement de ces données sur ce poste.').check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(configRow).toContainText('Activée');

    // 3. Enregistrement : import de l'audio, puis transcription locale — aperçu « aucune donnée ne quitte le poste ».
    await rubrique(nav, 'Enregistrements');
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    await stubOpenDialog(app, audio);
    await page.getByRole('button', { name: 'Importer un fichier audio…' }).click();
    const card = page.locator('[data-recording="comite.wav"]');
    await expect(card).toBeVisible();
    // Un seul geste pour le moteur du poste : une phrase près du bouton, ni aperçu ni case (D-27 : le moteur du poste n'envoie rien).
    await expect(card).toContainText('La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part.');
    // Mandat D-288, r1-sources (RD-4d, CH-345) : une seule case, « Ne pas garder le son après la transcription », décochée ; aucun aperçu, aucune autre case.
    await expect(card.getByRole('checkbox')).toHaveCount(1);
    await expect(card.getByRole('checkbox', { name: 'Ne pas garder le son après la transcription' })).not.toBeChecked();
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    // 4. Transcription persistée et affichée : texte du moteur visible, en-tête en français, valeurs enregistrées repliées.
    const tr = card.locator('[data-transcript="1"]');
    await expect(tr.locator('.recordings-text')).toContainText('transcription locale simulée', { timeout: 60_000 });
    await expect(tr).toContainText('Transcription n° 1');
    await expect(tr.locator('summary', { hasText: 'Détails techniques' })).toBeVisible();
    await app.close();
  } finally {
    if (saved.dir === undefined) delete process.env.POS_STT_ENGINE_DIR;
    else process.env.POS_STT_ENGINE_DIR = saved.dir;
    if (saved.worker === undefined) delete process.env.POS_STT_WORKER;
    else process.env.POS_STT_WORKER = saved.worker;
  }
});
