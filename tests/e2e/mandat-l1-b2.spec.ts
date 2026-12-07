/**
 * Mandat D-288, lot 1, tranche L1-B2 — après fermeture de l'assistant sur un échec, la réunion de lancement est créée depuis
 * l'onglet Réunions, dans l'étape prévue, une seule fois (parcours d'écran, données fictives).
 *
 * Une méthode prévoit une « Réunion de lancement » dans l'étape « Réalisation », alors qu'un projet neuf est en « Cadrage ».
 * Pannes simulées **dans le processus principal, pour l'essai seulement** (gestionnaire du canal du pont enveloppé, comme
 * `mandat-l1-reunion-unique.spec.ts` ; le produit ne lit aucune variable d'essai) :
 * - `refus` : le service répond par un refus (rien n'est écrit) ;
 * - `perdue` : le service crée la réunion, puis la réponse est perdue (le pont rejette l'appel).
 *
 * Parcours 1 : création de la réunion refusée dans l'assistant, assistant quitté (la confirmation renvoie à l'onglet Réunions) ;
 * onglet Réunions : « Planifier une réunion » propose la réunion prévue, dans « Réalisation » ; réponse perdue, puis nouvel essai :
 * la réunion créée est retrouvée, rien n'est recréé ; une seule réunion, dans « Réalisation », une seule planification au Journal ;
 * elle n'est plus proposée ; une réunion libre reste dans l'étape courante (comportement inchangé).
 * Parcours 2 : réponse perdue dans l'assistant, puis « Réessayer les éléments en échec » : la réunion n'est pas recréée.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const definition: MethodDefinition = {
  ...structuredClone(phasesMethod_1_0_0),
  key: 'user.lancement_l1b2',
  version: '1.0.0',
  name: 'Lancement fictif B2',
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

type Panne = 'refus' | 'perdue';
/** Pannes simulées côté processus principal (essai seulement) : le prochain appel de la méthode subit la panne indiquée. */
async function pannes(app: ElectronApplication, list: [string, Panne][]): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { channel, list }) => {
      const g = globalThis as unknown as { __pannesB2?: Map<string, string>; __appelsB2?: string[] };
      g.__appelsB2 = [];
      if (!g.__pannesB2) {
        const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
        const original = handlers.get(channel);
        if (!original) throw new Error('canal du pont introuvable');
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, async (event, payload: { method?: string }) => {
          const method = String(payload?.method);
          g.__appelsB2!.push(method);
          const mode = g.__pannesB2!.get(method);
          g.__pannesB2!.delete(method);
          if (mode === 'refus') return { ok: false, error: { code: 'FORBIDDEN', message: 'Refus simulé pour l’essai.' } };
          const r = await original(event, payload);
          if (mode === 'perdue') throw new Error('Réponse perdue pour l’essai.');
          return r;
        });
      }
      g.__pannesB2 = new Map(list);
    },
    { channel: IPC_INVOKE_CHANNEL, list },
  );
}
const appels = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appelsB2: string[] }).__appelsB2.slice());

interface ItemRow { id: string; title: string; typeKey: string; phase: string | null }
async function etat(page: Page, projectName: string) {
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list');
  const project = projects.find((p) => p.name === projectName)!;
  const items = await api<ItemRow[]>(page, 'items.list', { projectId: project.id });
  const history = await api<{ action: string }[]>(page, 'history.list', { projectId: project.id });
  return {
    reunions: items.filter((i) => i.typeKey === 'reunion').map((i) => [i.title, i.phase]),
    planifiees: history.filter((h) => h.action === 'meetings.scheduled').length,
  };
}

async function espaceEtMethode(page: Page, dossier: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill('Espace fictif');
  await page.getByLabel('Dossier de l’espace').fill(join(dossier, 'Espace fictif'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fictif');
  await api(page, 'methods.importDefinition', { definition });
}

async function nouveauProjet(page: Page, nom: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Lancement fictif B2/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(nom);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTestId('wizard-step')).toHaveText('Étape 3 sur 3');
}

test('assistant quitté sur un échec : la réunion de lancement est planifiée depuis l’onglet Réunions, dans son étape, une seule fois', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espaceEtMethode(page, s.workspaces);
  await nouveauProjet(page, 'Portail fictif');
  const dialog = page.getByRole('dialog', { name: 'Nouveau projet — éléments de départ' });
  const list = dialog.getByRole('list', { name: 'Éléments de départ' });
  const lancement = list.locator('[data-starter="lancement"]');
  await lancement.getByLabel(/^Date — Réunion de lancement/).fill('2026-12-15');

  // Refus de la création de la réunion : la note est créée, la réunion non ; l'écran dit où la retrouver.
  await pannes(app, [['meetings.schedule', 'refus']]);
  await dialog.getByRole('button', { name: 'Créer les éléments cochés' }).click();
  await expect(lancement).toContainText('Non créé : Refus simulé pour l’essai.');
  await expect(lancement).toContainText('la réunion reste proposée, dans son étape, par « Planifier une réunion »');
  await expect(list.locator('[data-starter="note"]')).toContainText('Créé.');

  // L'assistant est quitté : la confirmation renvoie à l'onglet Réunions.
  await dialog.getByRole('button', { name: 'Terminer' }).click();
  const quitter = page.getByRole('dialog', { name: 'Quitter sans créer les éléments de départ ?' });
  await expect(quitter).toContainText('Une réunion prévue restera proposée, dans son étape, par « Planifier une réunion » (onglet Réunions du projet)');
  await quitter.getByRole('button', { name: 'Quitter sans créer' }).click();
  await expect(dialog).toBeHidden();
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [], planifiees: 0 });

  // Onglet Réunions : la réunion prévue est proposée, dans « Réalisation ».
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.locator('.meetings-row')).toHaveCount(0);
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const planifier = page.getByRole('dialog', { name: 'Planifier une réunion' });
  const prevue = planifier.getByLabel('Réunion prévue par la méthode');
  await expect(prevue.locator('option')).toHaveText(['Aucune : nouvelle réunion', 'Réunion de lancement — étape « Réalisation »']);
  await prevue.selectOption({ label: 'Réunion de lancement — étape « Réalisation »' });
  await expect(planifier.getByTestId('meetings-starter-phase')).toContainText('dans l’étape « Réalisation »');
  await expect(planifier.locator('#meetings-title')).toHaveValue('Réunion de lancement');

  // Réponse perdue : la réunion est créée mais l'écran reçoit une erreur ; nouvel essai : retrouvée, rien n'est recréé.
  await pannes(app, [['meetings.schedule', 'perdue']]);
  await planifier.getByRole('button', { name: 'Planifier' }).click();
  await expect(planifier.locator('.banner, [role="alert"]').filter({ hasText: 'Réponse perdue pour l’essai' }).first()).toBeVisible();
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], planifiees: 1 });
  await planifier.getByRole('button', { name: 'Planifier' }).click();
  await expect(planifier).toBeHidden();
  await expect(page.getByText(/« Réunion de lancement » existe déjà \(R-\d+\) : rien n’a été recréé\./)).toBeVisible();
  // Un seul envoi de la création (celui dont la réponse est perdue) ; la liste relue avant chaque essai (l'onglet la relit aussi).
  const vus = await appels(app);
  expect(vus.filter((m) => m === 'meetings.schedule')).toEqual(['meetings.schedule']);
  expect(vus.lastIndexOf('meetings.list')).toBeGreaterThan(vus.indexOf('meetings.schedule'));
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], planifiees: 1 });
  await expect(page.locator('.meetings-row')).toHaveCount(1);
  await expect(page.locator('.meetings-row.selected')).toContainText('Réunion de lancement');

  // Plus proposée ; une réunion libre reste rattachée à l'étape courante (comportement inchangé).
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await expect(planifier.getByLabel('Réunion prévue par la méthode')).toHaveCount(0);
  await planifier.locator('#meetings-title').fill('Point d’équipe fictif');
  await planifier.getByRole('button', { name: 'Planifier' }).click();
  await expect(planifier).toBeHidden();
  expect(await etat(page, 'Portail fictif')).toEqual({
    reunions: [
      ['Réunion de lancement', 'realisation'],
      ['Point d’équipe fictif', 'cadrage'],
    ],
    planifiees: 2,
  });
  await app.close();
});

test('assistant : réponse perdue puis « Réessayer » — la réunion créée est retrouvée, jamais recréée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espaceEtMethode(page, s.workspaces);
  await nouveauProjet(page, 'Portail perdu');
  const dialog = page.getByRole('dialog', { name: 'Nouveau projet — éléments de départ' });
  const list = dialog.getByRole('list', { name: 'Éléments de départ' });
  const lancement = list.locator('[data-starter="lancement"]');
  await lancement.getByLabel(/^Date — Réunion de lancement/).fill('2026-12-15');

  await pannes(app, [['meetings.schedule', 'perdue']]);
  await dialog.getByRole('button', { name: 'Créer les éléments cochés' }).click();
  await expect(lancement).toContainText('La réponse n’a pas été confirmée : un nouvel essai vérifie d’abord que la réunion n’existe pas déjà.');
  expect(await etat(page, 'Portail perdu')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], planifiees: 1 });

  await dialog.getByRole('button', { name: 'Réessayer les éléments en échec' }).click();
  await expect(dialog).toBeHidden();
  const vus = await appels(app);
  expect(vus.filter((m) => m === 'meetings.schedule' || m === 'items.create')).toEqual(['items.create', 'meetings.schedule']);
  expect(vus.lastIndexOf('meetings.list')).toBeGreaterThan(vus.indexOf('meetings.schedule'));
  expect(await etat(page, 'Portail perdu')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], planifiees: 1 });
  await app.close();
});
