/**
 * Mandat D-288, lot 1, tranche L1-B — réunion de lancement créée une seule fois (parcours d'écran, données fictives).
 *
 * Une méthode prévoit une « Réunion de lancement » dans l'étape « Réalisation », alors qu'un projet neuf est en « Cadrage ».
 * Panne simulée **dans le processus principal, pour l'essai seulement** (gestionnaire du canal du pont enveloppé, comme
 * `sm30-tests-a-e.spec.ts` ; le produit ne lit aucune variable d'essai) : le premier appel de création de la réunion
 * (`meetings.schedule`) et le premier rattachement après coup (`items.update`, ancien parcours) échouent. Depuis L1-B, la
 * réunion naît dans son étape en un seul appel : le rattachement n'existe plus, c'est la création elle-même qui tombe.
 * « Réessayer les éléments en échec » ne renvoie que la réunion ; la note déjà créée n'est pas recréée. Réouverture
 * (application fermée puis relancée) : exactement une réunion, dans « Réalisation », une seule planification au Journal.
 * Sur la base (deux appels), le rattachement refusé laissait la réunion en « Cadrage » marquée « Non créé » : un nouvel
 * essai en créait une seconde.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';

const definition: MethodDefinition = {
  ...structuredClone(phasesMethod_1_0_0),
  key: 'user.lancement_fictif',
  version: '1.0.0',
  name: 'Lancement fictif',
  modules: {
    ...(phasesMethod_1_0_0.modules ?? {}),
    [STARTER_MODULE_ID]: {
      items: [
        { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage' },
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'realisation' },
      ],
    },
  },
};

async function api<T>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { message: string } }> } }).projectOs;
      const r = await b.invoke(method, params);
      if (!r.ok) throw new Error(`${method} : ${r.error?.message}`);
      return r.data;
    },
    { method, params },
  ) as Promise<T>;
}

/** Panne simulée côté processus principal (essai seulement) : le prochain appel de chacune de ces méthodes échoue. */
async function pannes(app: ElectronApplication, methods: string[]): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { channel, methods }) => {
      const g = globalThis as unknown as { __pannes?: Set<string>; __appels?: string[] };
      g.__appels = [];
      if (!g.__pannes) {
        const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
        const original = handlers.get(channel);
        if (!original) throw new Error('canal du pont introuvable');
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, (event, payload: { method?: string }) => {
          const method = String(payload?.method);
          g.__appels!.push(method);
          if (g.__pannes!.delete(method)) return { ok: false, error: { code: 'INTERNAL', message: 'Panne simulée pour l’essai.' } };
          return original(event, payload);
        });
      }
      g.__pannes = new Set(methods);
    },
    { channel: IPC_INVOKE_CHANNEL, methods },
  );
}
const appels = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());

interface ItemRow { id: string; title: string; typeKey: string; phase: string | null }
async function etat(page: Page, projectName: string) {
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list');
  const project = projects.find((p) => p.name === projectName)!;
  const items = await api<ItemRow[]>(page, 'items.list', { projectId: project.id });
  const history = await api<{ action: string }[]>(page, 'history.list', { projectId: project.id });
  return {
    reunions: items.filter((i) => i.typeKey === 'reunion').map((i) => [i.title, i.phase]),
    notes: items.filter((i) => i.typeKey === 'livrable').map((i) => [i.title, i.phase]),
    planifiees: history.filter((h) => h.action === 'meetings.scheduled').length,
  };
}

test('réunion de lancement : panne simulée, « Réessayer », réouverture — une seule réunion, dans son étape', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace fictif');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace fictif'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fictif');
  await api(page, 'methods.importDefinition', { definition });
  const dialog = page.getByRole('dialog');

  // Création du projet : étape 3, éléments de départ.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Lancement fictif/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail fictif');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTestId('wizard-step')).toHaveText('Étape 3 sur 3');
  const list = dialog.getByRole('list', { name: 'Éléments de départ' });
  const lancement = list.locator('[data-starter="lancement"]');
  await expect(lancement).toContainText('étape « Réalisation »');
  await lancement.getByLabel(/^Date — Réunion de lancement/).fill('2026-12-15');

  // Panne simulée : la création de la réunion (et, pour l'ancien parcours, son rattachement) échoue une fois.
  await pannes(app, ['meetings.schedule', 'items.update']);
  await dialog.getByRole('button', { name: 'Créer les éléments cochés' }).click();
  await expect(lancement).toContainText('Non créé : Panne simulée pour l’essai.');
  await expect(list.locator('[data-starter="note"]')).toContainText('Créé.');
  await expect(dialog.getByText(/Le projet et les autres éléments sont gardés/)).toBeVisible();
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [], notes: [['Note de cadrage', 'cadrage']], planifiees: 0 });

  // « Réessayer » : seule la réunion repart, une fois ; l'étape se ferme.
  await dialog.getByRole('button', { name: 'Réessayer les éléments en échec' }).click();
  await expect(dialog).toBeHidden();
  expect((await appels(app)).filter((m) => m === 'meetings.schedule' || m === 'items.create' || m === 'items.update')).toEqual(['items.create', 'meetings.schedule', 'meetings.schedule']);
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], notes: [['Note de cadrage', 'cadrage']], planifiees: 1 });

  // Réouverture : application fermée puis relancée ; la liste des réunions du projet n'en montre qu'une.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Portail fictif');
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.locator('.meetings-row')).toHaveCount(1);
  await expect(page.locator('.meetings-row').first()).toContainText('Réunion de lancement');
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], notes: [['Note de cadrage', 'cadrage']], planifiees: 1 });
  await app.close();
});
