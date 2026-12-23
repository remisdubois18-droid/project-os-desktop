/**
 * Mandat D-288, tranche r2-seance — parcours réels dans l'application assemblée (données fictives, faux micro Chromium,
 * moteur de transcription factice `tests/helpers/mandat-r2-seance-stt-stub.cjs`, un passage par seconde de son) :
 * (a) Claire ouvre la Tenue, démarre l'enregistrement, projette « COPIL-v2.pdf », passe au point suivant, change de
 *     diapositive, met en pause puis reprend, passe au point suivant, arrête et conserve, transcrit. « Compte rendu → Le texte
 *     parlé » : « 3 points sur 4 ont un repère (3 posés par la séance) », chaque repère dit « posé par la séance (passage au
 *     point à …) » ; elle en retire un au clavier ; relance de l'application : il n'est pas reproposé ; le brouillon dit
 *     « Propos non recueillis de … à … (pause) » au point concerné ;
 * (b) panne : projet clôturé pendant la Tenue, la console refuse d'écrire ; la séance continue (point suivant), rien n'est
 *     écrit, aucune erreur n'interrompt la séance ;
 * (c) VTT d'un COPIL Teams (r1-sources) : « Aucun repère de séance pour un enregistrement importé », deux repères posés à la
 *     main, brouillon : « Paul Durand : Le budget révisé est prêt… » sous « 2. Budget ».
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { MinutesSourceInfo } from '../../src/core/contracts/api/meetings';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';
import { ouvrirEcranPublic } from './helpers/ecran-public';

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

/** Faux moteur du poste : fichiers factices et processus de travail de la tranche (aiguillages POS_STT_* existants, CH-88). */
function fakeEngine(s: Sandbox): () => void {
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/mandat-r2-seance-stt-stub.cjs');
  return () => {
    if (saved.dir === undefined) delete process.env.POS_STT_ENGINE_DIR;
    else process.env.POS_STT_ENGINE_DIR = saved.dir;
    if (saved.worker === undefined) delete process.env.POS_STT_WORKER;
    else process.env.POS_STT_WORKER = saved.worker;
  };
}

type Cap = { id: string; status: string; bytes: number };

test('(a)(b) Tenue enregistrée et projetée : repères posés par la séance, retrait gardé après relance, propos non recueillis au brouillon ; console refusée sans interrompre la séance', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');
  test.setTimeout(240_000);
  const s = sandbox();
  const restore = fakeEngine(s);
  const wsDir = join(s.workspaces, 'Espace COPIL');
  const pdf = join(s.root, 'COPIL-v2.pdf');
  writeFileSync(pdf, makePdf(3, { size: [640, 360] }));
  let { app, page } = await launch(s, { fakeMedia: true });
  try {
    await createSpace(page, 'Espace COPIL', wsDir);
    // Décor par l'interface de programmation : projet, réunion, quatre points, pièce jointe, notice et accord.
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL du partenaire', date: '2026-12-08' });
    for (const title of ['Accueil', 'Budget', 'Divers', 'Clôture']) await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title });
    await api(page, 'meetings.addAttachment', { meetingId: meeting.id, sourcePath: pdf });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    const source = () => api<MinutesSourceInfo>(page, 'meetings.minutesSource', { meetingId: meeting.id });
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId: meeting.id });

    // Tenue : la console ouvre la séance au point « Accueil ».
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await expect(r1.locator('[data-console-current]')).toHaveText('Accueil');

    // Démarrer l'enregistrement, projeter « COPIL-v2.pdf », Suivant, diapositive suivante, pause, reprise, Suivant.
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    const slides = r1.locator('[data-slides]');
    await slides.getByLabel('Présentation').selectOption({ label: 'COPIL-v2.pdf' });
    await slides.locator('[data-slides-open]').click();
    await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 1 sur 3', { timeout: 30_000 });
    await page.waitForTimeout(2_000); // attente voulue : temps d'enregistrement entre deux repères de séance
    await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
    await expect(r1.locator('[data-console-current]')).toHaveText('Budget');
    await r1.getByRole('button', { name: 'Diapositive suivante' }).click();
    await expect(slides.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 3');
    await page.waitForTimeout(2_000); // attente voulue : temps d'enregistrement entre deux repères de séance
    await panel.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 10_000 }).toBe('paused');
    await page.waitForTimeout(2_000); // attente voulue : durée de la pause dans l'enregistrement
    await panel.getByRole('button', { name: 'Reprendre' }).click();
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 10_000 }).toBe('active');
    await page.waitForTimeout(1_000); // attente voulue : temps d'enregistrement après la reprise
    await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
    await expect(r1.locator('[data-console-current]')).toHaveText('Divers');
    await page.waitForTimeout(3_000); // attente voulue : temps d'enregistrement avant l'arrêt
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 15_000 }).toBe('finished');

    // Transcrire (moteur factice), puis « Compte rendu → Le texte parlé ».
    const card = panel.locator('[data-recording^="capture-"]');
    await card.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(card.locator('[data-transcript="1"]')).toContainText('Transcription n° 1', { timeout: 60_000 });
    // Journal (rendu pour l'enregistrement retenu, donc après la transcription) : heure, point, pièce (nom et empreinte relus par
    // le service), diapositive ; rien d'autre.
    const entries = (await source()).session!.entries;
    expect(entries.map((e) => e.kind)).toEqual(['point', 'slide', 'point', 'slide', 'point']);
    expect(entries[1]).toMatchObject({ kind: 'slide', fileName: 'COPIL-v2.pdf', slide: 1, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(entries[3]).toMatchObject({ kind: 'slide', fileName: 'COPIL-v2.pdf', slide: 2 });

    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    await expect(mode.getByLabel('Le texte parlé')).toBeChecked();
    const spoken = mode.locator('[data-spoken]');
    await expect(spoken.locator('[data-marks-summary]')).toHaveText('3 points sur 4 ont un repère (3 posés par la séance).');
    const marks = spoken.locator('.meetings-spoken-marks li');
    await expect(marks).toHaveCount(3);
    await expect(marks.nth(0)).toContainText(/1\. Accueil — commence à 0:00 — posé par la séance \(point en cours au début de l’enregistrement, \d\d:\d\d\)/);
    await expect(marks.nth(1)).toContainText(/2\. Budget — commence à 0:0\d — posé par la séance \(passage au point à \d\d:\d\d\)/);
    await expect(marks.nth(2)).toContainText(/3\. Divers — commence à 0:0\d — posé par la séance \(passage au point à \d\d:\d\d\)/);
    await expect(spoken.locator('[data-no-session-marks]')).toHaveCount(0);
    await spoken.scrollIntoViewIfNeeded();
    await shot(page, 'r2-seance-01-reperes-de-seance');

    // Retirer le repère de « Budget », au clavier (focus visible, Entrée).
    const retirer = marks.nth(1).getByRole('button', { name: 'Retirer le repère' });
    await marks.nth(0).getByRole('button', { name: 'Retirer le repère' }).focus();
    await page.keyboard.press('Tab');
    await expect(retirer).toBeFocused();
    // Texte évalué dans la page : le projet TypeScript des essais n'a pas la bibliothèque DOM.
    const focusOk = (await page.evaluate(`(() => {
      const c = getComputedStyle(document.activeElement);
      return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || (!!c.boxShadow && c.boxShadow !== 'none');
    })()`)) as boolean;
    expect(focusOk, 'focus visible sur « Retirer le repère »').toBe(true);
    await page.keyboard.press('Enter');
    await expect(spoken.locator('[data-marks-summary]')).toHaveText('2 points sur 4 ont un repère (2 posés par la séance).');
    await expect(spoken).not.toContainText('2. Budget — commence');

    // Relance de l'application : le repère retiré n'est pas reproposé.
    await app.close();
    ({ app, page } = await launch(s, { fakeMedia: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace COPIL');
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1b = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1b.getByRole('tab', { name: 'Compte rendu' }).click();
    const spoken2 = r1b.locator('[data-minutes-mode] [data-spoken]');
    await expect(spoken2.locator('[data-marks-summary]')).toHaveText('2 points sur 4 ont un repère (2 posés par la séance).');
    await expect(spoken2).not.toContainText('2. Budget — commence');

    // Brouillon : la pause dite par la règle unique, au point concerné (le texte de « Budget » est revenu à « Accueil »).
    await r1b.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    const faits = r1b.getByLabel('Faits et échanges');
    // La phrase est sous « 1. Accueil », sans titre de point entre les deux ; « 2. Budget », sans note, est repris seul (NOV-07).
    await expect(faits).toHaveValue(/1\. Accueil\n\s+Texte parlé :\n(?:(?!\n\d+\. )[\s\S])*Propos non recueillis de \d\d:\d\d à \d\d:\d\d \(pause\)(?:(?!\n\d+\. )[\s\S])*\n2\. Budget\n+3\. Divers\n\s+Texte parlé :/);
    await faits.scrollIntoViewIfNeeded();
    await shot(page, 'r2-seance-02-brouillon-propos-non-recueillis');

    // Relance 1 (D3) : retour à la Tenue, « Reprendre la projection » : la diapositive reprise est notée, puis sa fermeture.
    await r1b.getByRole('tab', { name: 'Tenue' }).click();
    await expect(r1b.locator('[data-seance-reprise]')).toContainText('diapositive 2');
    await ouvrirEcranPublic(app, () => r1b.locator('[data-seance-reprendre]').click());
    const slides2 = r1b.locator('[data-slides]');
    await expect(slides2.locator('[data-slide-number]')).toHaveText('Diapositive 2 sur 3', { timeout: 30_000 });
    const lastKinds = async () => (await api<MinutesSourceInfo>(page, 'meetings.minutesSource', { meetingId: meeting.id })).session!.entries.slice(-2);
    await expect.poll(async () => (await lastKinds()).map((e) => `${e.kind}:${e.slide ?? ''}`)).toEqual(['point:', 'slide:2']);
    expect((await lastKinds())[1]).toMatchObject({ fileName: 'COPIL-v2.pdf' });
    await slides2.locator('[data-slides-close]').click();
    await expect.poll(async () => (await lastKinds()).map((e) => e.kind)).toEqual(['slide', 'slides_closed']);
    await r1b.getByRole('button', { name: 'Arrêter la projection' }).click();

    // (b) Panne : projet clôturé pendant la Tenue. La console ne peut plus écrire ; la séance continue, rien n'est écrit.
    await expect(r1b.locator('[data-console-current]')).toBeVisible();
    const p = await api<{ project: { rev: number } }>(page, 'projects.get', { id: project.id });
    await api(page, 'projects.close', { id: project.id, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await page.waitForTimeout(1_000); // attente voulue : écritures en cours et clôture reçues avant le relevé (aucun signe visible sûr)
    const before = (await api<MinutesSourceInfo>(page, 'meetings.minutesSource', { meetingId: meeting.id })).session!.entries.length;
    const current = (await r1b.locator('[data-console-current]').textContent())!;
    await r1b.getByRole('button', { name: current === 'Clôture' ? 'Précédent' : 'Suivant', exact: true }).click();
    await expect(r1b.locator('[data-console-current]')).not.toHaveText(current);
    await page.waitForTimeout(1_000); // attente voulue : vérification négative : la console n'écrit rien
    expect((await api<MinutesSourceInfo>(page, 'meetings.minutesSource', { meetingId: meeting.id })).session!.entries.length).toBe(before);
    await expect(page.locator('.banner-error, [role="alert"]')).toHaveCount(0);
  } finally {
    await app.close().catch(() => undefined);
    restore();
  }
});

test('(c) VTT d’un COPIL Teams : aucun repère de séance pour un enregistrement importé ; « Paul Durand : … » au brouillon', async () => {
  const s = sandbox();
  mkdirSync(join(s.root, 'recus'), { recursive: true });
  const vtt = join(s.root, 'recus', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
  const { app, page } = await launch(s);
  try {
    await createSpace(page, 'Espace partenaire', join(s.workspaces, 'Espace partenaire'));
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL du partenaire', date: '2026-12-08' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Ouverture' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await openMeeting(page, 'Partenariat', 'R-1');
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    // La Tenue est ouverte (journal écrit) avant l'import : il ne donne aucun repère à une transcription importée.
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await r1.getByRole('button', { name: 'Suivant', exact: true }).click();
    await expect(r1.locator('[data-console-current]')).toHaveText('Budget');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel.getByRole('button', { name: 'Importer une transcription…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer une transcription' });
    await stubOpenDialog(app, vtt);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await dialog.getByLabel('Plateforme').fill('Teams');
    await dialog.getByLabel('Autorisée par').fill('Marie Martin (hôte)');
    await dialog.getByLabel('Date de l’autorisation').fill('2026-12-08');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    const spoken = mode.locator('[data-spoken]');
    await expect(spoken.locator('[data-no-session-marks]')).toHaveText('Aucun repère de séance pour un enregistrement importé : posez les repères à la main.');
    await expect(spoken.locator('[data-marks-summary]')).toContainText('Aucun repère de point');
    await spoken.getByRole('button', { name: 'Un point commence ici' }).first().click();
    await spoken.getByRole('button', { name: '1. Ouverture' }).click();
    await spoken.getByRole('button', { name: 'Un point commence ici' }).nth(1).click();
    await spoken.getByRole('button', { name: '2. Budget' }).click();
    await expect(spoken.locator('[data-marks-summary]')).toHaveText('2 points sur 2 ont un repère.');
    await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    const faits = r1.getByLabel('Faits et échanges');
    await expect(faits).toHaveValue(/1\. Ouverture\n\s+Texte parlé :\n\s+Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire\./);
    await expect(faits).toHaveValue(/2\. Budget\n\s+Texte parlé :\n\s+Paul Durand : Le budget révisé est prêt\. Je l’enverrai avant vendredi\./);
    expect(await faits.inputValue()).not.toMatch(/inconnu/i);
    await faits.scrollIntoViewIfNeeded();
    await shot(page, 'r2-seance-03-intervenants');
  } finally {
    await app.close();
  }
});
