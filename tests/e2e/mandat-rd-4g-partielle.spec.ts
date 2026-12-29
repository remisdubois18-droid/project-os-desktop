/**
 * Mandat D-288, tranche rd-4g (RD-4g) — application assemblée (Electron réel) avec le **faux moteur à passages**
 * (`tests/helpers/mandat-rd-4g-stt-stub.cjs`, fichiers de modèle factices). Aucun vrai moteur, aucun Windows.
 *
 * Geste : Claire lance la transcription d'un long enregistrement, l'annule après quatre passages reçus ; elle lit la
 * transcription « Partielle (jusqu’à 12 min) » ; elle relance, le moteur tombe en panne après deux passages (rien de
 * nouveau n'est gardé : la première va plus loin) ; elle relance, panne après cinq passages (seconde partielle, jusqu'à
 * 15 min, qui remplace la première) ; réunion tenue, « Préparer le compte rendu » dit la partielle et relance la
 * transcription complète : elle s'affiche et les deux partielles sont repliées, remplacées (aucun doublon à l'écran).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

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

test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'SAUTÉ : aiguillages POS_STT_* ignorés en empaqueté, faux moteur non injectable (CH-88) ; essai joué sur les sources construites seulement');

test('transcription annulée puis coupée : partielles signalées, relance complète sans doublon', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace rd-4g');
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const control = join(s.root, 'stub-control.json');
  const setStub = (x: Record<string, unknown>) => writeFileSync(control, JSON.stringify(x));
  const keys = ['POS_STT_ENGINE_DIR', 'POS_STT_WORKER', 'POS_STUB_RD4G_CONTROL'] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/mandat-rd-4g-stt-stub.cjs');
  process.env.POS_STUB_RD4G_CONTROL = control;
  const audio = join(s.root, 'comite-long.wav');
  writeFileSync(audio, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 2), LOCAL_STT_SAMPLE_RATE)));

  try {
    const { app, page } = await launch(s);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace rd-4g');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace rd-4g');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple' });
    const meetingId = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' })).meeting.id;
    await api(page, 'recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'Claire', other: '' } });

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte du portail');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
    await expect(panel.getByRole('heading', { name: 'Transcription', exact: true })).toBeVisible();
    await stubOpenDialog(app, audio);
    await panel.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await panel.getByRole('button', { name: 'Importer un fichier audio ou vidéo…' }).click();
    const card = panel.locator('[data-recording="comite-long.wav"]');
    await expect(card).toBeVisible();

    // 1. Annulation après quatre passages de trois minutes : partielle jusqu'à 12 min.
    setStub({ passages: 10, delayMs: 300, stopAfter: 4, stop: 'hang' });
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    const bar = card.locator('progress[aria-label="Avancement de la transcription"]');
    await expect(bar).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => Number(await bar.getAttribute('value')), { timeout: 20_000 }).toBeGreaterThanOrEqual(43);
    await card.getByRole('button', { name: 'Annuler la transcription' }).click();
    await expect(card).toContainText('Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle.');
    await card.getByRole('button', { name: 'Oui, annuler' }).click();
    const v1 = card.locator('[data-transcript="1"]');
    await expect(v1).toBeVisible({ timeout: 15_000 });
    await expect(v1.locator('[data-transcript-header]')).toContainText('Partielle (jusqu’à 12 min)');
    await expect(v1.locator('[data-partial-sentence]')).toContainText('seuls les passages reçus avant l’arrêt sont là (jusqu’à 12 min)');
    await expect(v1.locator('[data-transcript-text]')).toContainText('Passage 4 : Claire présente le point 4.');
    await expect(v1.locator('[data-transcript-text]')).not.toContainText('Passage 5');
    // Relance 1 : l'étape « Transcrire » dit ce qui est gardé ; jamais « rien n’a été conservé » au-dessus d'une partielle.
    await expect(card.locator('.transcription-cancelled')).toHaveText('Transcription annulée : les passages reçus avant l’arrêt sont gardés comme transcription partielle n° 1 (jusqu’à 12 min). Relancez la transcription pour obtenir le texte complet.');
    await expect(card).not.toContainText('rien n’a été conservé');
    await v1.scrollIntoViewIfNeeded();
    await shot(page, 'rd-4g-01-partielle-annulee');

    // 2. Panne du moteur après deux passages (6 min) : la partielle n° 1, qui va plus loin, reste seule (relance 2).
    setStub({ passages: 10, delayMs: 50, stopAfter: 2, stop: 'crash' });
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(card.locator('[data-failure]')).toBeVisible({ timeout: 20_000 });
    await expect(card.locator('[data-failure] .transcription-technical')).toContainText('transcription partielle n° 1, qui va plus loin (jusqu’à 12 min), reste gardée');
    await expect(card.locator('p[data-kept-partial]')).toHaveText('Rien de nouveau n’est gardé ; la transcription partielle n° 1 (jusqu’à 12 min) reste la dernière. Relancez la transcription pour obtenir le texte complet.');
    await expect(card.locator('[data-transcript="2"]')).toHaveCount(0);
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'rd-4g-02-partielle-plus-courte');

    // 3. Panne après cinq passages (15 min) : seconde partielle, qui remplace la première (repliée).
    setStub({ passages: 10, delayMs: 50, stopAfter: 5, stop: 'crash' });
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    const v2 = card.locator('[data-transcript="2"]');
    await expect(v2.locator('[data-transcript-header]')).toContainText('Partielle (jusqu’à 15 min)', { timeout: 20_000 });
    await expect(card.locator('[data-failure]')).toBeVisible();
    await expect(card.locator('p[data-kept-partial]')).toContainText('transcription partielle n° 2 (jusqu’à 15 min)');
    await expect(card.locator('[data-replaced-partials] > summary')).toHaveText('1 transcription partielle remplacée');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'rd-4g-03-partielle-panne');

    // 4. Réunion tenue : « Préparer le compte rendu » dit la partielle et relance la transcription complète (relance 2).
    const m = await api<{ meeting: { rev: number } }>(page, 'meetings.get', { meetingId });
    await api(page, 'items.transition', { id: meetingId, rev: m.meeting.rev, to: 'tenue' });
    const meeting = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await expect(meeting.locator('[data-meeting-state="held"]')).toBeVisible();
    await meeting.getByRole('tab', { name: 'Compte rendu' }).click();
    const block = meeting.locator('[data-minutes-processing]');
    await expect(block.locator('[data-step="transcription"]')).toContainText('Transcription : partielle (jusqu’à 15 min, version 2) : relancez la transcription pour obtenir le texte complet');
    await block.scrollIntoViewIfNeeded();
    await shot(page, 'rd-4g-04-compte-rendu-partielle');
    setStub({ passages: 10, delayMs: 20 });
    await block.getByRole('button', { name: 'Transcrire et préparer le brouillon' }).click();
    await expect(block.locator('[data-step="transcription"]')).toContainText('Transcription : faite (version 3)', { timeout: 30_000 });
    const v3 = card.locator('[data-transcript="3"]');
    await expect(v3.locator('[data-transcript-text]')).toContainText('Passage 10 : Claire présente le point 10.', { timeout: 20_000 });
    await expect(v3.locator('[data-transcript-header]')).not.toContainText('Partielle');
    const replaced = card.locator('[data-replaced-partials]');
    await expect(replaced.locator(':scope > summary')).toHaveText('2 transcriptions partielles remplacées');
    // Hors du repli, une seule transcription : la complète (aucun doublon des passages).
    await expect(card.locator(':scope > .recordings-transcript')).toHaveCount(1);
    await expect(card.locator(':scope > .recordings-transcript')).toHaveAttribute('data-transcript', '3');
    const list = await api<{ transcripts: { version: number; partialUntilMs?: number | null; replacedBy?: number | null }[] }[]>(page, 'recordings.list', { meetingId });
    expect(list[0]!.transcripts.map((t) => [t.version, t.partialUntilMs ?? null, t.replacedBy ?? null])).toEqual([
      [1, 720000, 2],
      [2, 900000, 3],
      [3, null, null],
    ]);
    await replaced.evaluate((d) => d.setAttribute('open', ''));
    await expect(replaced).toContainText('remplacée par la transcription partielle n° 2, qui va au moins aussi loin');
    await expect(replaced).toContainText('remplacée par la transcription complète n° 3');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'rd-4g-05-complete');
    await app.close();
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});
