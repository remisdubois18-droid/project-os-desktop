/**
 * Mandat D-288, tranche r2-source — parcours réels dans l'application assemblée (données fictives, faux micro Chromium, moteur de
 * transcription factice `tests/helpers/mandat-r2-source-stt-stub.cjs`, un passage par seconde de son) :
 * (a) RD-3c : Claire enregistre la séance, projette « COPIL-v2.pdf », passe à la diapositive 2 et propose une action par la boîte
 *     « Proposer… » ; arrêt et conservation. Onglet Propositions : « Source : proposée à …, à 00:00:0x de l'enregistrement, point
 *     « Budget », pendant « COPIL-v2.pdf », diapositive 2 (empreinte …) » ; texte pas encore transcrit : dit, sans lien ; après
 *     « Transcrire » : **Lire le passage** ouvre le texte parlé au passage, marqué et focalisé ;
 * (b) RD-3a (D-300) : la réunion enregistrée est clôturée (ailleurs que dans l'écran) : rien n'est lancé, le bloc propose
 *     « Transcrire et préparer le brouillon ». Elle corrige « Participants », puis clique : transcription sur ce poste, repères
 *     posés par la séance, brouillon régénéré avec le texte parlé, correction gardée ;
 * (c) panne : application fermée pendant la transcription → au retour, « interrompue », **Relancer** ; rien n'est relancé seul ;
 *     Relancer termine la chaîne.
 * (b) et (c) demandent le fournisseur du moteur du poste au bloc (passage 1 de la note `livraisons/r2-source.md`).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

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

/** Faux moteur du poste : fichiers factices et processus de travail de la tranche (aiguillages POS_STT_* existants, CH-88). */
function fakeEngine(s: Sandbox, hold: string): () => void {
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER, hold: process.env.POS_STUB_R2_SOURCE_HOLD };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/mandat-r2-source-stt-stub.cjs');
  process.env.POS_STUB_R2_SOURCE_HOLD = hold;
  return () => {
    for (const [k, v] of [
      ['POS_STT_ENGINE_DIR', saved.dir],
      ['POS_STT_WORKER', saved.worker],
      ['POS_STUB_R2_SOURCE_HOLD', saved.hold],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
}

type Cap = { id: string; status: string; bytes: number };

/** Décor par l'interface de programmation : projet, réunion, deux points, pièce jointe, notice et accord. */
async function decor(page: Page, s: Sandbox) {
  const pdf = join(s.root, 'COPIL-v2.pdf');
  writeFileSync(pdf, makePdf(3, { size: [640, 360] }));
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL du partenaire', date: '2026-12-08' });
  for (const title of ['Budget', 'Divers']) await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title });
  await api(page, 'meetings.addAttachment', { meetingId: meeting.id, sourcePath: pdf });
  await api(page, 'recordings.setNotice', { notice: NOTICE });
  await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  return { project, meeting };
}

/** Enregistre quelques secondes dans la Tenue, puis arrête et conserve. */
async function record(page: Page, meetingId: string, during?: () => Promise<void>) {
  const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId });
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
  await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
  await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
  if (during) await during();
  await page.waitForTimeout(3_000); // attente voulue : quelques secondes d'enregistrement avant l'arrêt
  await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
  await expect.poll(async () => (await caps())[0]?.status, { timeout: 15_000 }).toBe('finished');
  return r1;
}

/** Clôture de la réunion par l'interface de programmation (clôture faite ailleurs que dans l'écran de la réunion). */
async function close(page: Page, meetingId: string) {
  const m = await api<MeetingDetail>(page, 'meetings.get', { meetingId });
  await api(page, 'items.transition', { id: meetingId, rev: m.meeting.rev, to: 'tenue' });
  await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"] [data-meeting-state="held"]')).toBeVisible();
}

test('(a) RD-3c : source exacte d’une proposition faite pendant la projection, « Lire le passage » ouvre le texte au passage', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');
  test.setTimeout(240_000);
  const s = sandbox();
  const restore = fakeEngine(s, join(s.root, 'aucune-attente'));
  const { app, page } = await launch(s, { fakeMedia: true });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  try {
    await createSpace(page, 'Espace COPIL', join(s.workspaces, 'Espace COPIL'));
    const { meeting } = await decor(page, s);
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1 = await record(page, meeting.id, async () => {
      // Projection de « COPIL-v2.pdf », diapositive 2, puis proposition par la boîte « Proposer… » du point « Budget ».
      const r = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
      const slides = r.locator('[data-slides]');
      await slides.getByLabel('Présentation').selectOption({ label: 'COPIL-v2.pdf' });
      await slides.locator('[data-slides-open]').click();
      await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 3', { timeout: 30_000 });
      await r.getByRole('button', { name: 'Diapositive suivante' }).click();
      await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 3');
      await page.waitForTimeout(2_000); // attente voulue : temps d'enregistrement sur la diapositive 2
      await r.locator('li.meetings-point').nth(0).getByRole('button', { name: /Proposer une action ou une décision/ }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Nature de l’élément proposé').selectOption('action');
      await dialog.getByLabel('Intitulé').fill('Réviser le budget');
      await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
      await expect(dialog).toBeHidden();
    });

    // Avant la transcription : l'instant et la pièce sont dits ; le texte n'est pas encore là.
    // Étape « Propositions » de la barre de la réunion (`MeetingView.tsx`), pas de la barre du projet : exception écrite dans
    // `tests/unit/onglets-projet-garde.test.ts` (relance 2, R4).
    await r1.getByRole('tab', { name: /Propositions/ }).click();
    const card = r1.locator('[data-proposal-title="Réviser le budget"]');
    const source = card.locator('[data-proposal-source]');
    const sentence = /Source : proposée à \d\d:\d\d, à 00:00:0\d de l’enregistrement, point « Budget », pendant « COPIL-v2\.pdf », diapositive 2 \(empreinte [0-9a-f]{12}\)\./;
    await expect(source).toContainText(sentence);
    await expect(source).toContainText('Texte de cet enregistrement non disponible ici');
    await expect(source.getByRole('button', { name: 'Lire le passage' })).toHaveCount(0);

    // Transcription par le bouton existant du panneau (moteur factice du poste).
    const card2 = page.locator(`[data-recording-panel="${meeting.id}"]`).locator('[data-recording^="capture-"]');
    await card2.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(card2.locator('[data-transcript="1"]')).toContainText('Transcription n° 1', { timeout: 60_000 });

    await expect(source).toContainText(sentence);
    await expect(source.getByRole('button', { name: 'Lire le passage' })).toBeVisible();
    await source.scrollIntoViewIfNeeded();
    await shot(page, 'r2-source-03-source-de-la-proposition');
    await source.getByRole('button', { name: 'Lire le passage' }).click();
    await expect(r1.getByRole('tab', { name: 'Compte rendu' })).toHaveAttribute('aria-selected', 'true');
    const passage = r1.locator('[data-passage-source]').first();
    await expect(passage).toBeVisible();
    await expect(passage).toBeFocused();
    await expect(passage).toContainText(/Passage \d+\./);
    await shot(page, 'r2-source-04-passage-ouvert');
    expect(problems).toEqual([]);
  } finally {
    await app.close().catch(() => undefined);
    restore();
  }
});

test('(b) RD-3a : clôture d’une réunion enregistrée, un clic transcrit et régénère le brouillon, correction gardée', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');
  test.setTimeout(240_000);
  const s = sandbox();
  const restore = fakeEngine(s, join(s.root, 'aucune-attente'));
  const { app, page } = await launch(s, { fakeMedia: true });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  try {
    await createSpace(page, 'Espace COPIL', join(s.workspaces, 'Espace COPIL'));
    const { meeting } = await decor(page, s);
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1 = await record(page, meeting.id);
    await close(page, meeting.id);

    // Clôture faite ailleurs : rien n'est lancé ; le bloc de clôture propose le geste.
    const prompt = r1.locator('[data-closure-prompt]');
    await expect(prompt).toBeVisible();
    await expect(prompt.getByRole('button', { name: 'Transcrire et préparer le brouillon' })).toBeVisible();
    const recs = await api<{ transcripts: unknown[] }[]>(page, 'recordings.list', { meetingId: meeting.id });
    expect(recs.flatMap((r) => r.transcripts)).toEqual([]);
    await prompt.scrollIntoViewIfNeeded();
    await shot(page, 'r2-source-01-bloc-de-cloture');

    // Compte rendu : Claire corrige « Participants » et enregistre, puis lance la chaîne depuis le bloc de suivi.
    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const block = r1.locator('[data-minutes-processing]');
    await expect(block.locator('[data-step="transcription"]')).toContainText('Transcription : à faire');
    await expect(block.locator('[data-step="draft"]')).toContainText(/Brouillon\s: tiré de vos notes à \d\d:\d\d/);
    await r1.getByRole('textbox', { name: 'Participants' }).fill('Claire, Marie Martin (corrigé à la main)');
    await r1.getByRole('button', { name: 'Enregistrer les corrections' }).click();
    await expect(r1.getByText('Corrections non enregistrées')).toHaveCount(0);
    await block.getByRole('button', { name: 'Transcrire et préparer le brouillon' }).click();
    await expect(block.locator('[data-step="transcription"]')).toContainText('Transcription : faite (version 1)', { timeout: 60_000 });
    await expect(block.locator('[data-step="draft"]')).toContainText(/Brouillon\s: régénéré à \d\d:\d\d, avec le texte parlé\s; vos corrections enregistrées sont gardées/, { timeout: 30_000 });
    await expect(block.locator('[data-step="marks"]')).toContainText(/posé par la séance/);
    await expect(r1.getByRole('textbox', { name: 'Participants' })).toHaveValue('Claire, Marie Martin (corrigé à la main)');
    await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Texte parlé\s:/);
    await expect(block.getByRole('button')).toHaveCount(0);
    await block.scrollIntoViewIfNeeded();
    await shot(page, 'r2-source-02-brouillon-prepare');
    expect(problems).toEqual([]);
  } finally {
    await app.close().catch(() => undefined);
    restore();
  }
});

test('(c) panne : application fermée pendant la transcription → au retour « interrompue », Relancer ; rien n’est relancé seul', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');
  test.setTimeout(240_000);
  const s = sandbox();
  const hold = join(s.root, 'attendre');
  const restore = fakeEngine(s, hold);
  let { app, page } = await launch(s, { fakeMedia: true });
  try {
    await createSpace(page, 'Espace COPIL', join(s.workspaces, 'Espace COPIL'));
    const { meeting } = await decor(page, s);
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1 = await record(page, meeting.id);
    await close(page, meeting.id);
    // Départ par le bouton du bandeau de clôture : l'onglet « Compte rendu » s'ouvre, le focus est sur le titre du bloc (R6).
    writeFileSync(hold, 'le moteur factice attend');
    await r1.locator('[data-closure-prompt]').getByRole('button', { name: 'Transcrire et préparer le brouillon' }).click();
    await expect(r1.getByRole('tab', { name: 'Compte rendu' })).toHaveAttribute('aria-selected', 'true');
    const block = r1.locator('[data-minutes-processing]');
    await expect(block.getByRole('heading', { name: 'Préparer le compte rendu' })).toBeFocused();
    await expect(block.locator('[data-step="transcription"]')).toContainText(/Transcription\s: en cours/, { timeout: 30_000 });
    await expect(block.getByRole('button', { name: 'Annuler la transcription' })).toBeVisible();
    await page.waitForTimeout(1_000); // attente voulue : transcription en cours un moment avant la fermeture (aucun signe sûr)

    // Fermeture de l'application pendant la transcription.
    await app.close();
    ({ app, page } = await launch(s, { fakeMedia: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace COPIL');
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1b = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    // Le bloc de clôture ne repropose pas le départ : la chaîne est interrompue, elle se suit dans « Compte rendu ».
    await expect(r1b.locator('[data-closure-prompt]')).toHaveCount(0);
    await r1b.getByRole('tab', { name: 'Compte rendu' }).click();
    const block2 = r1b.locator('[data-minutes-processing]');
    await expect(block2.locator('[data-step="transcription"]')).toContainText('Transcription : interrompue');
    await expect(block2.getByRole('button', { name: 'Relancer' })).toBeVisible();
    await shot(page, 'r2-source-05-interrompue-relancer');
    // Rien n'est relancé seul.
    await page.waitForTimeout(2_000); // attente voulue : vérification négative : rien n'est relancé seul
    const recs = await api<{ id: string; transcripts: unknown[] }[]>(page, 'recordings.list', { meetingId: meeting.id });
    expect(recs.flatMap((r) => r.transcripts)).toEqual([]);
    expect(await api(page, 'recordings.transcriptionProgress', { recordingId: recs[0]!.id })).toBeNull();

    // Relancer, moteur libre : la chaîne va au bout.
    rmSync(hold, { force: true });
    await block2.getByRole('button', { name: 'Relancer' }).click();
    await expect(block2.locator('[data-step="transcription"]')).toContainText('Transcription : faite (version 1)', { timeout: 60_000 });
    await expect(block2.locator('[data-step="draft"]')).toContainText(/Brouillon\s: régénéré à \d\d:\d\d, avec le texte parlé/, { timeout: 30_000 });
  } finally {
    rmSync(hold, { force: true });
    await app.close().catch(() => undefined);
    restore();
  }
});
