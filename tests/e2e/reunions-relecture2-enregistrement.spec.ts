/**
 * G-reunions-1 (UC-30), sur l'application construite, avec le faux micro de Chromium : quitter la réunion pendant un enregistrement ne
 * coupe plus rien ; le bandeau le montre sur tous les écrans et ramène à la réunion. Fermer la fenêtre pose la question.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
type Cap = { status: string; bytes: number; seconds: number; gaps: { kind: string }[] | null };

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

test('quitter la réunion pendant l’enregistrement : bandeau sur tous les écrans, pause, retour, arrêt ; fermer la fenêtre demande d’abord', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace micro');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace micro'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail', exact: true }).click();
    await expect(page.locator('.sidebar-ws-name')).toBeVisible();
    if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Réunions internes', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: '2026-12-08' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId: meeting.id });
    const bandeau = page.locator('[data-recording-banner]');

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Réunions internes', { exact: true });
    await ongletProjet(page, 'Réunions', { exact: true });
    await page
      .getByRole('navigation', { name: 'Réunions du projet' })
      .getByRole('button', { name: /R-1 Comité de suivi/ })
      .click();
    await deplierOutilsReunion(page);
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);
    await expect(bandeau).toHaveAttribute('data-recording-banner', 'en-cours');
    await expect(bandeau.getByRole('button', { name: 'Revenir à la réunion' })).toHaveCount(0);

    // Autre rubrique : l'enregistrement continue, le bandeau reste en vue.
    await rubrique(page, 'Projets');
    await expect(panel).toHaveCount(0);
    await expect(bandeau).toBeInViewport();
    const avant = (await caps())[0]!.bytes;
    await expect.poll(async () => (await caps())[0]!.bytes, { timeout: 20_000 }).toBeGreaterThan(avant);
    expect((await caps())[0]).toMatchObject({ status: 'active', gaps: [] });
    await shot(page, 'reunions-relecture2-bandeau');

    // Pause et reprise depuis le bandeau : le passage manqué est noté.
    await bandeau.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(bandeau).toHaveAttribute('data-recording-banner', 'pause');
    await expect.poll(async () => (await caps())[0]?.status).toBe('paused');
    await bandeau.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await expect.poll(async () => (await caps())[0]?.status).toBe('active');

    // Fermer la fenêtre : question d'abord ; refuser garde la fenêtre et l'enregistrement.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    const question = page.getByRole('dialog', { name: 'Arrêter l’enregistrement ?' });
    await expect(question).toContainText('Comité de suivi');
    await question.getByRole('button', { name: 'Continuer l’enregistrement' }).click();
    await expect(question).toHaveCount(0);
    expect((await caps())[0]?.status).toBe('active');

    // Retour à la réunion, puis arrêt : un seul enregistrement, avec sa pause.
    await bandeau.getByRole('button', { name: 'Revenir à la réunion' }).click();
    await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();
    await bandeau.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(bandeau).toHaveCount(0);
    await expect.poll(async () => (await caps())[0]?.status).toBe('finished');
    expect((await caps())[0]?.gaps).toMatchObject([{ kind: 'pause' }]);
    expect(await api<unknown[]>(page, 'recordings.list', { meetingId: meeting.id })).toHaveLength(1);

    // Arrière-plan actif (défaut) : la croix ne cache pas un micro ouvert. Accepter arrête, garde le son, puis cache la fenêtre.
    const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible());
    await deplierOutilsReunion(page);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect.poll(async () => (await caps()).some((c) => c.status === 'active' && c.bytes > 0), { timeout: 20_000 }).toBe(true);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    await question.getByRole('button', { name: 'Arrêter et quitter' }).click();
    await expect.poll(visible).toBe(false);
    expect((await caps()).map((c) => c.status)).toEqual(['finished', 'finished']);
  } finally {
    await app.close();
  }
});
