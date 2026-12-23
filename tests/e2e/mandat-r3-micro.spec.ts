/**
 * Mandat D-288, tranche r3-micro (RD-1b, partie micro ; décision D-304 du propriétaire) — parcours sur l'application
 * construite, faux micro de Chromium (`--use-fake-device-for-media-stream`) :
 * - sans test, `getUserMedia` reste refusé (garde inchangée) ;
 * - avant le COPIL, Claire ouvre la réunion, panneau **Transcription**, étape « Source du son », et lance **Tester le
 *   micro** au clavier, **sans accord d'enregistrement** : voyant « Micro ouvert pour un test — rien n’est enregistré »,
 *   barre de niveau qui bouge (niveau > 0), état écrit, compte à rebours ; **Arrêter le test** : micro rendu ;
 * - rien n'est écrit : aucune capture, aucun accord, aucun fichier d'enregistrement, Journal inchangé ;
 * - puis la capture de la réunion démarre comme d'habitude (accord exigé) ; pendant la capture, le test est
 *   indisponible et dit pourquoi ;
 * - pannes : page rechargée au milieu d'un test (micro rendu), application relancée au milieu d'un test (micro refusé à
 *   la relance, nouveau test permis).
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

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

/** Demande directe du micro par l'interface (hors composant) : « accordé » ou le nom de l'erreur. */
async function rawMicrophone(page: Page): Promise<string> {
  return page.evaluate(async () => {
    try {
      const media = (navigator as unknown as { mediaDevices: { getUserMedia(c: { audio: boolean }): Promise<{ getTracks(): { stop(): void }[] }> } }).mediaDevices;
      const stream = await media.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return 'accordé';
    } catch (e) {
      return (e as Error).name;
    }
  });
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

const filesUnder = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { recursive: true }).map(String).sort() : []);

test('test du micro avant le COPIL : sans accord, rien n’est enregistré, arrêt, micro rendu ; puis capture avec accord ; pannes : rechargement et relance au milieu', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace de Claire');
  let { app, page } = await launch(s, { fakeMedia: true });
  try {
    await createSpace(page, 'Espace de Claire', wsDir);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’accueil', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL', date: '2026-12-10' });
    await api(page, 'meetings.addParticipant', { meetingId: meeting.id, name: 'Marie Martin', role: 'Sponsor' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    const { meeting: revue } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Revue', date: '2026-12-11' });

    // Sans test armé, le micro reste refusé à l'interface (garde inchangée).
    expect(await rawMicrophone(page)).not.toBe('accordé');

    await openMeeting(page, 'Refonte de l’accueil', 'R-1');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await expect(panel).toContainText('Aucun accord d’enregistrement en vigueur');
    const source = panel.locator('[data-step="source"]');
    const startBtn = source.getByRole('button', { name: 'Tester le micro' });
    await expect(startBtn).toBeEnabled();
    await expect(source).toContainText('Rien n’est enregistré : seul le niveau du son est montré, 30 secondes au plus.');
    const journalBefore = await api<unknown[]>(page, 'history.list', {});
    const recDir = join(wsDir, 'files', 'recordings');
    const filesBefore = filesUnder(recDir);

    // Clavier : focus sur le bouton, Entrée.
    await startBtn.focus();
    await page.keyboard.press('Enter');
    const live = source.locator('[data-mic-test="running"]');
    await expect(live).toContainText('Micro ouvert pour un test — rien n’est enregistré');
    await expect(source.locator('[data-mic-test-announce]')).toHaveText('Test du micro commencé : rien n’est enregistré. Il s’arrête seul au bout de 30 secondes.');
    const stopBtn = source.getByRole('button', { name: 'Arrêter le test' });
    await expect(stopBtn).toBeFocused();
    // Le niveau bouge (faux micro de Chromium : bips réguliers) et son état est écrit.
    await expect.poll(async () => Number(await live.locator('[role="meter"]').getAttribute('aria-valuenow')), { timeout: 10_000 }).toBeGreaterThan(0);
    await expect(live.locator('[data-mic-level]')).toHaveText(/^(Bon|Faible|Aucun son)$/);
    await expect(live.locator('[data-mic-countdown]')).toContainText(/Arrêt automatique dans \d+ secondes?\./);
    await source.scrollIntoViewIfNeeded();
    await shot(page, 'r3-micro-01-test-en-cours');
    // Pendant le test, « Démarrer l'enregistrement » est indisponible même case cochée : aucun accord ne peut être écrit
    // par un clic que la garde refuserait.
    await panel.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await expect(panel.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeDisabled();
    await expect(source).toContainText('Arrêtez le test du micro avant de démarrer l’enregistrement.');

    await stopBtn.click();
    await expect(source.locator('[data-mic-test="ended"]')).toBeVisible();
    await expect(source.locator('[data-mic-test-announce]')).toHaveText('Test du micro terminé : le micro est libéré, rien n’a été enregistré.');
    await expect(startBtn).toBeFocused();
    // Micro rendu : la garde le refuse de nouveau.
    expect(await rawMicrophone(page)).not.toBe('accordé');
    // Rien n'est écrit : aucune capture, aucun accord, aucun fichier d'enregistrement, Journal inchangé.
    const st = await api<{ recordingConsent: unknown; captures: unknown[]; recordings: unknown[] }>(page, 'recordings.meeting', { meetingId: meeting.id });
    expect(st.recordingConsent).toBeNull();
    expect(st.captures).toEqual([]);
    expect(st.recordings).toEqual([]);
    expect(filesUnder(recDir)).toEqual(filesBefore);
    expect(await api<unknown[]>(page, 'history.list', {})).toEqual(journalBefore);

    // Puis l'enregistrement de la réunion, comme d'habitude : accord exigé (case d'information, premier geste).
    await expect(panel.getByLabel('Les participants ont reçu l’information ci-dessus')).toBeChecked();
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect.poll(async () => (await api<{ status: string }[]>(page, 'recordings.captures', { meetingId: meeting.id })).map((c) => c.status)).toEqual(['active']);
    await expect(panel).toContainText('Enregistrement accordé le');
    // Pendant la capture : le test est indisponible et le dit.
    await expect(startBtn).toBeDisabled();
    await expect(source).toContainText('Une capture du micro est en cours : le test est indisponible pendant une capture.');
    await source.scrollIntoViewIfNeeded();
    await shot(page, 'r3-micro-02-indisponible-pendant-capture');
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect.poll(async () => (await api<{ status: string }[]>(page, 'recordings.captures', { meetingId: meeting.id })).map((c) => c.status)).toEqual(['finished']);
    await expect(startBtn).toBeEnabled();

    // Changement de réunion pendant un test (relance 1, R1) : l'autre réunion s'ouvre au repos, le micro est libéré, et
    // « Démarrer l'enregistrement » n'y est pas laissé indisponible.
    await startBtn.click();
    await expect(source.locator('[data-mic-test="running"]')).toBeVisible();
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-2 / }).click();
    const panelRevue = page.locator(`[data-recording-panel="${revue.id}"]`);
    const sourceRevue = panelRevue.locator('[data-step="source"]');
    await expect(sourceRevue.getByRole('button', { name: 'Tester le micro' })).toBeEnabled();
    await expect(sourceRevue.locator('[data-mic-test="idle"]')).toBeVisible();
    await expect(panelRevue.locator('[data-mic-test-blocks-capture]')).toHaveCount(0);
    await expect.poll(() => rawMicrophone(page), { timeout: 10_000 }).not.toBe('accordé');
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();

    // Panne 1 : page rechargée au milieu d'un test — le micro est rendu (aucune demande accordée après le rechargement).
    await startBtn.click();
    await expect(source.locator('[data-mic-test="running"]')).toBeVisible();
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Claire');
    await expect.poll(() => rawMicrophone(page), { timeout: 10_000 }).not.toBe('accordé');

    // Panne 2 : application relancée au milieu d'un test — à la relance, le micro est refusé et un nouveau test est permis.
    await openMeeting(page, 'Refonte de l’accueil', 'R-1');
    const panel2 = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel2.locator('[data-step="source"]').getByRole('button', { name: 'Tester le micro' }).click();
    await expect(panel2.locator('[data-mic-test="running"]')).toBeVisible();
    await app.close();
    ({ app, page } = await launch(s, { fakeMedia: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Claire');
    expect(await rawMicrophone(page)).not.toBe('accordé');
    await openMeeting(page, 'Refonte de l’accueil', 'R-1');
    const panel3 = page.locator(`[data-recording-panel="${meeting.id}"]`);
    const source3 = panel3.locator('[data-step="source"]');
    await source3.getByRole('button', { name: 'Tester le micro' }).click();
    await expect(source3.locator('[data-mic-test="running"]')).toBeVisible();
    await source3.getByRole('button', { name: 'Arrêter le test' }).click();
    await expect(source3.locator('[data-mic-test="ended"]')).toBeVisible();
    expect(await rawMicrophone(page)).not.toBe('accordé');
    // Toujours rien d'écrit par les tests : une seule capture (celle de la réunion), un seul accord.
    const st2 = await api<{ captures: unknown[] }>(page, 'recordings.captures', { meetingId: meeting.id }).catch(() => null);
    expect(Array.isArray(st2) ? st2.length : -1).toBe(1);
  } finally {
    await app.close();
  }
});
