/**
 * SM-23 — « Essayer ma méthode » par scénarios (§21, parcours E10) dans l'application assemblée (Electron réel, Linux, personne
 * devant l'écran). Parcours : méthode au format 2 (l'Atelier) copiée par le pont d'API ; à l'écran, « Essayer ma méthode » ouvre les
 * scénarios ; on choisit les réponses de la maquette (Standard · Oui · Non / Critique · Non · Oui) et les écarts attendus s'écrivent ;
 * une réponse changée met l'écran à jour en 300 ms au plus (mesuré dans la page) ; aucun appel d'API pendant l'essai (espion côté
 * processus principal), aucun projet, aucun événement ; 1024×640 : aucun défilement horizontal. `total_changes` : essai d'intégration
 * `sm23-essai-sans-ecriture`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { atelier } from '../helpers/sm22-atelier';
import { rubrique } from './helpers/espaces';

async function api<T = unknown>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
async function installSpy(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __appels: string[] };
    g.__appels = [];
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) => {
      g.__appels.push(String(payload?.method));
      return original(event, payload);
    });
  }, IPC_INVOKE_CHANNEL);
}
const calls = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());

/** Change une liste de choix dans la page et mesure, dans la page, le temps jusqu'à ce que le texte attendu soit à l'écran (deux images). */
async function changerEtMesurer(page: Page, region: string, question: string, valeur: string, attendu: string): Promise<number> {
  return page.evaluate(
    async ({ region, question, valeur, attendu }) => {
      // Le projet type les essais sans DOM : la page est lue par une valeur globale non typée.
      const g = globalThis as any;
      const document = g.document;
      const requestAnimationFrame = g.requestAnimationFrame.bind(g);
      const section = document.querySelector(`section[aria-label="${region}"]`)!;
      const select = [...section.querySelectorAll('select')].find((x: any) => x.labels?.[0]?.textContent?.trim() === question)!;
      const t0 = g.performance.now();
      const setter = Object.getOwnPropertyDescriptor(g.HTMLSelectElement.prototype, 'value')!.set!;
      setter.call(select, valeur);
      select.dispatchEvent(new g.Event('change', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      const ms = g.performance.now() - t0;
      if (!(document.body.textContent ?? '').replace(/\s+/g, ' ').includes(attendu)) throw new Error(`texte absent après le changement : ${attendu}`);
      return ms;
    },
    { region, question, valeur, attendu },
  );
}

test('essai par scénarios : maquette, écarts écrits, 300 ms, aucun appel, aucun projet, aucun événement, petit écran', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essai');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essai'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essai');
  const key = 'user.atelier_sm23';
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: 'Méthode Atelier', definition: atelier(key) });
  await page.reload();
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Modifier « Méthode Atelier » v1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();

  const projectsBefore = await api<unknown[]>(page, 'projects.list', {});
  const eventsBefore = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  await installSpy(app);

  await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
  const dialog = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(dialog.getByRole('tab', { name: 'Scénarios', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(dialog).toContainText('Aucun projet n’est créé.');

  const un = dialog.getByRole('region', { name: 'Scénario 1' });
  await dialog.getByRole('button', { name: 'Ajouter un scénario' }).click();
  const deux = dialog.getByRole('region', { name: 'Scénario 2' });
  await expect(deux).toBeVisible();

  // Les réponses de la maquette, une à une, chacune mesurée dans la page.
  const mesures: number[] = [];
  await un.getByLabel('Criticité du projet').selectOption({ label: 'Standard' });
  await un.getByLabel('Le projet contient des données personnelles').selectOption({ label: 'Oui' });
  await un.getByLabel('Fournisseur externe').selectOption({ label: 'Non' });
  await deux.getByLabel('Le projet contient des données personnelles').selectOption({ label: 'Non' });
  await deux.getByLabel('Fournisseur externe').selectOption({ label: 'Oui' });
  mesures.push(await changerEtMesurer(page, 'Scénario 2', 'Criticité du projet', 'critique', 'Réunion « Réunion de bilan » : obligatoire seulement dans Scénario 2 (facultative dans Scénario 1).'));

  await expect(dialog).toContainText('Document « Analyse des données personnelles » : obligatoire seulement dans Scénario 1 (facultatif dans Scénario 2).');
  await expect(dialog).toContainText('Réunion « Réunion de lancement » : obligatoire seulement dans Scénario 2 (facultative dans Scénario 1).');
  await expect(un).toContainText('Analyse des données personnelles obligatoire');
  await expect(deux).toContainText('Réunion de lancement obligatoire');
  await expect(un).toContainText('Pour passer cette étape');
  await shot(page, 'sm23-essai-scenarios');

  // Retour : les écarts disparaissent quand les réponses se rejoignent.
  mesures.push(await changerEtMesurer(page, 'Scénario 2', 'Criticité du projet', 'standard', 'Réunion « Réunion de lancement » : obligatoire seulement dans Scénario 2'));
  mesures.push(await changerEtMesurer(page, 'Scénario 2', 'Fournisseur externe', 'non', 'Document « Analyse des données personnelles » : obligatoire seulement dans Scénario 1'));
  for (const ms of mesures) expect(ms).toBeLessThanOrEqual(300);

  // Le petit écran.
  await page.setViewportSize({ width: 1024, height: 640 });
  expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

  // L'onglet des cartes est toujours là.
  await dialog.getByRole('tab', { name: 'Cartes', exact: true }).click();
  await expect(dialog).toContainText('Ceci est un projet d’essai : il n’existe qu’à l’écran.');
  await dialog.getByRole('button', { name: 'Continuer à modifier' }).click();
  await expect(dialog).toBeHidden();

  // Rien n'est sorti de la fenêtre.
  // Le raccourci d'ajout est lu au démarrage, parfois un peu tard : une lecture, sans rapport avec l'essai de la méthode.
  const reads = new Set(['methods.validate', 'followups.projects', 'shell.getQuickAddShortcut']);
  expect((await calls(app)).filter((m) => !reads.has(m))).toEqual([]);
  expect(await api(page, 'projects.list', {})).toEqual(projectsBefore);
  expect((await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0).toBe(eventsBefore);
  await app.close();
});
