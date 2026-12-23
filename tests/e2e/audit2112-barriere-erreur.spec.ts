/**
 * Audit du 21/12/2026, RCI-02 et FSE-13 (chantier « Qualité du code, tranche 1 »), dans l'application assemblée.
 *
 * Panne simulée comme à l'audit : le processus principal rend une réponse de forme inattendue à une lecture
 * (`portfolio.overview`, lue par l'écran « Projets »). Avant : fenêtre grise, sans menu. Attendu :
 * - l'écran seul est remplacé par « Cet écran a rencontré un problème » ; le menu reste et mène ailleurs ;
 * - « Réessayer cet écran » le réaffiche une fois la panne passée ;
 * - une panne du cadre de l'espace lui-même donne « Project OS a rencontré un problème » et « Recharger la fenêtre », qui
 *   rend l'application ;
 * - le journal technique note `RENDER_ERROR` (classe et endroits du code, jamais le message) puis, à la fermeture, `APP_STOPPED`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { arretBrutal, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

/**
 * Fausse la réponse de `method` dans le processus principal (gestionnaire interne d'Electron enveloppé), tant que `broken` vaut
 * vrai ; `null` rétablit les réponses réelles.
 */
async function breakMethod(app: ElectronApplication, method: string | null, data: unknown = null): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, [channel, m, d]) => {
      const g = globalThis as unknown as { __posBreak?: { method: string | null; data: unknown } };
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => Promise<unknown>> })._invokeHandlers;
      if (!g.__posBreak) {
        const original = handlers.get(channel as string)!;
        g.__posBreak = { method: null, data: null };
        handlers.set(channel as string, async (event: unknown, payload: unknown) => {
          const b = g.__posBreak!;
          if (b.method && (payload as { method?: unknown } | null)?.method === b.method) return { ok: true, data: b.data };
          return original(event, payload);
        });
      }
      g.__posBreak.method = m as string | null;
      g.__posBreak.data = d;
    },
    [IPC_INVOKE_CHANNEL, method, data] as const,
  );
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Parties de l’application' });
const techLog = (userData: string) =>
  readFileSync(join(userData, 'logs', 'tech-log.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);

test('une erreur d’affichage ne vide plus la fenêtre : écran seul remplacé, menu gardé, fenêtre rechargeable, journal utile', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace barrière');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace barrière'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(menu(page)).toBeVisible();

  // 1. Écran « Projets » : la synthèse rend une forme inattendue (lignes qui ne sont pas une liste).
  await breakMethod(app, 'portfolio.overview', { rows: 42 });
  await rubrique(page, 'Projets');
  const screenAlert = page.locator('[data-error-boundary="screen"]');
  await expect(screenAlert).toBeVisible();
  await expect(screenAlert).toContainText('Cet écran a rencontré un problème');
  await expect(menu(page)).toBeVisible();
  expect(await page.locator('#root').evaluate((el) => el.textContent?.length ?? 0)).toBeGreaterThan(100);

  // 2. Panne passée : « Réessayer cet écran » réaffiche l'écran.
  await breakMethod(app, null);
  await screenAlert.getByRole('button', { name: 'Réessayer cet écran' }).click();
  await expect(page.getByRole('heading', { name: 'Projets', level: 1 })).toBeVisible();
  await expect(screenAlert).toHaveCount(0);

  // 3. Panne revenue, puis autre écran par le menu : l'incident est effacé avec le changement d'écran.
  await breakMethod(app, 'portfolio.overview', { rows: 42 });
  await rubrique(page, 'Mon travail');
  await rubrique(page, 'Projets');
  await expect(screenAlert).toBeVisible();
  await breakMethod(app, null);
  await rubrique(page, 'Mon travail');
  await expect(screenAlert).toHaveCount(0);

  // 4. Panne du cadre de l'espace lui-même (liste des projets lue par le menu, à l'ouverture de la fenêtre) : la barrière de
  //    toute la fenêtre prend le relais ; « Recharger la fenêtre », panne passée, rend l'application.
  await breakMethod(app, 'projects.list', { notAList: true });
  await page.reload();
  const windowAlert = page.locator('[data-error-boundary="window"]');
  await expect(windowAlert).toBeVisible({ timeout: 30_000 });
  await expect(windowAlert).toContainText('Project OS a rencontré un problème');
  expect(await page.locator('#root').evaluate((el) => el.children.length)).toBeGreaterThan(0);
  await breakMethod(app, null);
  await windowAlert.getByRole('button', { name: 'Recharger la fenêtre' }).click();
  await expect(menu(page)).toBeVisible({ timeout: 30_000 });
  await expect(windowAlert).toHaveCount(0);

  // 5. Journal : RENDER_ERROR avec la classe et les endroits du code, sans message ni donnée de l'espace.
  await expect.poll(() => techLog(userData).filter((r) => r.code === 'RENDER_ERROR').length).toBeGreaterThan(0);
  const renderErrors = techLog(userData).filter((r) => r.code === 'RENDER_ERROR');
  expect(renderErrors[0]).toMatchObject({ process: 'renderer', reason: 'screen', errorName: 'TypeError' });
  expect(renderErrors.some((r) => r.reason === 'window')).toBe(true);
  expect((renderErrors[0]!.frames as string[]).length).toBeGreaterThan(0);
  for (const f of renderErrors[0]!.frames as string[]) expect(f).toMatch(/^[A-Za-z0-9_.-]+\.[cm]?[jt]sx?:\d+:\d+$/);
  const raw = readFileSync(join(userData, 'logs', 'tech-log.jsonl'), 'utf8');
  expect(raw).not.toContain('Espace barrière');
  expect(raw).not.toContain('iterable');
  expect(raw).not.toContain(s.root);

  // 6. FSE-13 : fermeture normale → APP_STOPPED, et pas d'« arrêt anormal » au démarrage de cette session.
  await app.close();
  const codes = techLog(userData).map((r) => r.code);
  expect(codes).not.toContain('PREVIOUS_STOP_ABNORMAL');
  expect(codes).toContain('APP_STOPPED');
});

test('FSE-13 : après un arrêt brutal, le démarrage suivant le signale au journal technique', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  let { app } = await launch(s);
  const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
  await arretBrutal(app);
  ({ app } = await launch(s));
  await expect.poll(() => techLog(userData).map((r) => r.code)).toContain('PREVIOUS_STOP_ABNORMAL');
  await app.close();
  const codes = techLog(userData).map((r) => r.code);
  // Premier lancement : démarré, jamais arrêté proprement ; second : arrêt anormal signalé, puis arrêt propre.
  expect(codes.filter((c) => c === 'PREVIOUS_STOP_ABNORMAL')).toHaveLength(1);
  expect(codes.indexOf('PREVIOUS_STOP_ABNORMAL')).toBeLessThan(codes.lastIndexOf('APP_STARTED'));
  // APP_STOPPED après le dernier démarrage (une ligne PROCESS_GONE de la partie locale arrêtée peut suivre).
  expect(codes.lastIndexOf('APP_STOPPED')).toBeGreaterThan(codes.lastIndexOf('APP_STARTED'));
});
