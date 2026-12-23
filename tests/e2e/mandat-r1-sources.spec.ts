/**
 * Mandat D-288, tranche r1-sources — parcours réels dans l'application assemblée (données fictives, faux micro Chromium,
 * moteur de transcription factice `tests/helpers/stt-worker-stub.cjs`) :
 * (a) import d'un VTT façon Teams par le dialogue, provenance visible, « Le texte parlé », deux repères, brouillon : les
 *     passages sous chaque point ; (b) panne : fichier mal formé, refus qui nomme la ligne, rien d'ajouté ; (f) « Réglages » :
 *     la ligne du compte rendu publié ; (d) fermeture brutale pendant une capture, relance : capture interrompue et
 *     intervalle dit, la transcription importée et sa provenance toujours là ;
 * (c) faux micro : capture, pause, reprise, arrêt ; « Propos non recueillis de … à … (pause) » ;
 * (e) transcription simulée avec « Ne pas garder le son » : « Son supprimé après la transcription », le texte reste.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { arretBrutal, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { deplierOutilsReunion } from './helpers/blocs-replies';
const FIX = resolve('tests/fixtures/mandat-r1-sources');
const NOTICE = { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Claire', other: '' };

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

async function createSpace(page: Page, name: string, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
}

async function openMeeting(page: Page, projectName: string, ref: string): Promise<void> {
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: projectName }).first().click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: new RegExp(`${ref} `) }).click();
}

type Cap = { id: string; status: string; bytes: number; gaps: unknown[] | null; recordingId: string | null };

test('(a)(b)(d)(f) transcription d’un tiers importée avec sa provenance, reprise par point ; refus d’un fichier mal formé ; arrêt brutal pendant une capture ; ligne du compte rendu publié', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace partenaire');
  mkdirSync(join(s.root, 'recus'), { recursive: true });
  const vtt = join(s.root, 'recus', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
  const bad = join(s.root, 'recus', 'mal-forme.vtt');
  copyFileSync(join(FIX, 'mal-forme.vtt'), bad);
  let { app, page } = await launch(s, { fakeMedia: true });
  try {
    await createSpace(page, 'Espace partenaire', wsDir);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL du partenaire', date: '2026-12-08' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Ouverture' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await openMeeting(page, 'Partenariat', 'R-1');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    // Accord donné au premier geste (case d'information cochée) : le refus d'un fichier mal formé ne doit pas bloquer le geste suivant.
    await expect(panel).toContainText('Aucun accord d’enregistrement en vigueur');
    await panel.getByLabel('Les participants ont reçu l’information ci-dessus').check();

    // (b) Panne : fichier mal formé. Le refus nomme la ligne, le dialogue reste ouvert, rien n'est ajouté.
    await panel.getByRole('button', { name: 'Importer une transcription…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer une transcription' });
    await expect(dialog.getByRole('button', { name: 'Importer', exact: true })).toBeDisabled();
    await stubOpenDialog(app, bad);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await expect(dialog.locator('[data-import-file]')).toHaveText('mal-forme.vtt');
    await dialog.getByLabel('Plateforme').fill('Teams');
    await dialog.getByLabel('Autorisée par').fill('Marie Martin (hôte)');
    await dialog.getByLabel('Date de l’autorisation').fill('2026-12-08');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog.locator('[data-import-error]')).toContainText('Ligne 8 : horodatage illisible');
    await expect(dialog).toBeVisible();
    expect(await api<unknown[]>(page, 'recordings.list', { meetingId: meeting.id })).toEqual([]);
    await shot(page, 'r1-sources-02-refus-ligne');

    // (a) Le bon fichier : la carte dit « Transcription importée (sans son) » et la provenance ; aucune étape « Transcrire ».
    await stubOpenDialog(app, vtt);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await expect(dialog.locator('[data-import-file]')).toHaveText('copil-partenaire.vtt');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(panel).toContainText('Enregistrement accordé le');
    const card = panel.locator('[data-recording="copil-partenaire.vtt"]');
    await expect(card).toContainText('Transcription importée (sans son)');
    await expect(card.locator('[data-provenance]')).toHaveText('Provenance : Teams — autorisée par Marie Martin (hôte) le 08/12/2026');
    await expect(card.locator('[data-transcribe]')).toHaveCount(0);
    await expect(card.locator('[data-transcript-text]')).toContainText('Paul Durand : Le budget révisé est prêt.');
    expect(readdirSync(join(wsDir, 'files')).includes('recordings') ? readdirSync(join(wsDir, 'files', 'recordings'), { recursive: true }).map(String).filter((f) => f.endsWith('.vtt')) : []).toEqual([]);
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'r1-sources-01-transcription-importee');

    // (a) suite : « Le texte parlé », deux repères, brouillon : les passages sous chaque point.
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    await expect(mode.getByLabel('Le texte parlé')).toBeChecked();
    const spoken = mode.locator('[data-spoken]');
    await expect(spoken).toContainText('Enregistrement retenu : copil-partenaire.vtt.');
    await spoken.getByRole('button', { name: 'Un point commence ici' }).first().click();
    await spoken.getByRole('button', { name: '1. Ouverture' }).click();
    await expect(spoken.locator('[data-marks-summary]')).toContainText('1 point sur 2 a un repère.');
    await spoken.getByRole('button', { name: 'Un point commence ici' }).nth(1).click();
    await spoken.getByRole('button', { name: '2. Budget' }).click();
    await expect(spoken.locator('[data-marks-summary]')).toContainText('2 points sur 2 ont un repère.');
    await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    const faits = r1.getByLabel('Faits et échanges');
    await expect(faits).toHaveValue(/1\. Ouverture\n\s+Texte parlé :\n\s+Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire\./);
    await expect(faits).toHaveValue(/2\. Budget\n\s+Texte parlé :\n\s+Paul Durand : Le budget révisé est prêt\. Je l’enverrai avant vendredi\./);
    await shot(page, 'r1-sources-03-brouillon-par-point');

    // (f) « Réglages » de la rubrique « Enregistrements » : la ligne du compte rendu publié, en lecture seule.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Enregistrements');
    await autresGestes(page, 'Réglages : notice et conservation');
    const line = page.locator('[data-retention="published-minutes"]');
    await expect(line).toHaveText('Compte rendu publié : conservé, jamais supprimé par Project OS. Ses versions publiées sont figées.');
    await expect(line.locator('input, button, select')).toHaveCount(0);

    // (d) Capture du micro (faux périphérique), puis arrêt brutal de l'application pendant la capture.
    await openMeeting(page, 'Partenariat', 'R-1');
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId: meeting.id });
    await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(1_500); // attente voulue : quelques secondes d'enregistrement avant l'arrêt brutal
    await arretBrutal(app);
    ({ app, page } = await launch(s, { fakeMedia: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partenaire');
    const after = (await api<Cap[]>(page, 'recordings.captures', { meetingId: meeting.id }))[0]!;
    expect(after.status).toBe('interrupted');
    expect(after.gaps).toEqual([expect.objectContaining({ kind: 'interruption', to: null })]);
    await openMeeting(page, 'Partenariat', 'R-1');
    const panel2 = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await expect(panel2.locator('[data-capture-gaps]')).toContainText(/Propos non recueillis (à partir de \d\d:\d\d|après \d\d:\d\d:\d\d d’enregistrement) \(capture interrompue\)/);
    const card2 = panel2.locator('[data-recording="copil-partenaire.vtt"]');
    await expect(card2.locator('[data-provenance]')).toHaveText('Provenance : Teams — autorisée par Marie Martin (hôte) le 08/12/2026');
    await expect(card2.locator('[data-transcript-text]')).toContainText('Je l’enverrai avant vendredi.');
    await panel2.locator('[data-capture-gaps]').scrollIntoViewIfNeeded();
    await shot(page, 'r1-sources-04-apres-arret-brutal');
  } finally {
    await app.close().catch(() => undefined);
  }
});

test('(c) faux micro : pause puis reprise ; la carte dit « Propos non recueillis de … à … (pause) »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    await createSpace(page, 'Espace micro', join(s.workspaces, 'Espace micro'));
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Réunions internes', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Point d’équipe', date: '2026-12-08' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await openMeeting(page, 'Réunions internes', 'R-1');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId: meeting.id });
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    await panel.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 10_000 }).toBe('paused');
    // Pendant la pause, le panneau dit déjà l'intervalle ouvert.
    await expect(panel.locator('[data-capture-gaps]')).toContainText(/Propos non recueillis à partir de \d\d:\d\d \(pause\)/);
    await page.waitForTimeout(1_500); // attente voulue : durée de la pause dans l'enregistrement
    await panel.getByRole('button', { name: 'Reprendre' }).click();
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 10_000 }).toBe('active');
    await page.waitForTimeout(1_500); // attente voulue : temps d'enregistrement après la reprise
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 15_000 }).toBe('finished');
    const card = panel.locator('[data-recording^="capture-"]');
    await expect(card.locator('[data-gaps]')).toContainText(/Propos non recueillis de \d\d:\d\d à \d\d:\d\d \(pause\)/);
    const rec = (await api<{ gaps: { kind: string; from: string; to: string }[] }[]>(page, 'recordings.list', { meetingId: meeting.id }))[0]!;
    expect(rec.gaps).toEqual([expect.objectContaining({ kind: 'pause', from: expect.any(String), to: expect.any(String) })]);
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'r1-sources-05-propos-non-recueillis');
  } finally {
    await app.close();
  }
});

test('(e) transcription simulée avec « Ne pas garder le son » : le son est supprimé, le texte reste', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace de travail son');
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 2), LOCAL_STT_SAMPLE_RATE)));
  const { app, page } = await launch(s);
  try {
    await createSpace(page, 'Espace de travail son', wsDir);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet son', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-12-08' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await openMeeting(page, 'Projet son', 'R-1');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await stubOpenDialog(app, audio);
    await panel.getByRole('button', { name: 'Importer un fichier audio…' }).click();
    const card = panel.locator('[data-recording="comite.wav"]');
    const drop = card.getByLabel('Ne pas garder le son après la transcription');
    await expect(drop).not.toBeChecked();
    await drop.check();
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(card.locator('[data-transcript="1"]')).toContainText('Transcription n° 1', { timeout: 60_000 });
    await expect(card).toContainText('Son supprimé après la transcription');
    await expect(card).not.toContainText('Audio supprimé (conservation)');
    await expect(card.locator('[data-transcript-text]')).not.toBeEmpty();
    const dir = join(wsDir, 'files', 'recordings', meeting.id);
    expect(existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.wav')) : []).toEqual([]);
    const rec = (await api<{ audioDeletedBy: string | null }[]>(page, 'recordings.list', { meetingId: meeting.id }))[0]!;
    expect(rec.audioDeletedBy).toBe('after_transcription');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'r1-sources-06-son-non-garde');
  } finally {
    await app.close();
    if (saved.dir === undefined) delete process.env.POS_STT_ENGINE_DIR;
    else process.env.POS_STT_ENGINE_DIR = saved.dir;
    if (saved.worker === undefined) delete process.env.POS_STT_WORKER;
    else process.env.POS_STT_WORKER = saved.worker;
  }
});
