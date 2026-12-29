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
 * Parcours 3 : projet existant (créé sans l'assistant) d'une méthode de la bibliothèque : la réunion de départ est proposée,
 * « Aucune » par défaut ; rien n'est créé ni modifié sans geste ; une réunion libre garde le type de réunion par défaut.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { etapes_2_2_0 } from '../../src/core/methods/library/etapes-2.2.0';
import { DEFAULT_MEETING_TYPE } from '../../src/core/meetings/config';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet as ouvrirNouveauProjet } from './helpers/espaces';
import { tousLesProjets } from './helpers/projets-filtre';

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
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'realisation', meetingType: 'lancement' },
      ],
    },
    // Deux types de réunion : celui de la réunion prévue n'est pas le premier (celui d'une réunion libre par défaut).
    meetings: { meetingTypes: [DEFAULT_MEETING_TYPE, { key: 'lancement', label: 'Lancement', sections: [{ key: 'participants', kind: 'participants', title: 'Participants' }] }] },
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
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace fictif');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, 'Espace fictif'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fictif');
  await api(page, 'methods.importDefinition', { definition });
}

async function nouveauProjet(page: Page, nom: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirNouveauProjet(page);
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
  await expect(quitter).toContainText('Une réunion prévue restera proposée, dans son étape, par « Planifier une réunion » (rubrique « Réunions » du projet)');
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
  await expect(planifier.locator('#meetings-meeting-type')).toHaveValue('lancement');
  // Retour à « Aucune » : la réunion libre ne garde ni le titre ni le type de réunion de la réunion prévue.
  await prevue.selectOption({ label: 'Aucune : nouvelle réunion' });
  await expect(planifier.locator('#meetings-title')).toHaveValue('');
  await expect(planifier.locator('#meetings-meeting-type')).toHaveValue('');
  await expect(planifier.locator('#meetings-meeting-type')).toBeEnabled();
  await expect(planifier.getByTestId('meetings-starter-phase')).toHaveCount(0);
  await prevue.selectOption({ label: 'Réunion de lancement — étape « Réalisation »' });

  // Réponse perdue : la réunion est créée mais l'écran reçoit une erreur ; nouvel essai : retrouvée, rien n'est recréé.
  await pannes(app, [['meetings.schedule', 'perdue']]);
  await planifier.getByRole('button', { name: 'Planifier' }).click();
  await expect(planifier.locator('.banner, [role="alert"]').filter({ hasText: 'Réponse perdue pour l’essai' }).first()).toBeVisible();
  expect(await etat(page, 'Portail fictif')).toEqual({ reunions: [['Réunion de lancement', 'realisation']], planifiees: 1 });
  await planifier.getByRole('button', { name: 'Planifier' }).click();
  await expect(planifier).toBeHidden();
  await expect(page.getByText(/«\sRéunion de lancement\s» existe déjà \(R-\d+\)\s: rien n’a été recréé\./)).toBeVisible();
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

test('projet existant d’une méthode de la bibliothèque : la réunion de départ est proposée, rien n’est créé ni modifié sans geste', async () => {
  // Projet créé sans l'assistant (comme un projet d'avant L1-B2), avec une réunion libre déjà planifiée.
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace fictif');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace fictif'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fictif');
  await api(page, 'methods.importDefinition', { definition: etapes_2_2_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet existant fictif', methodKey: etapes_2_2_0.key });
  await api(page, 'meetings.schedule', { projectId: project.id, typeKey: 'reunion', title: 'Point d’équipe existant', date: '2026-12-10', meetingType: 'point_equipe' });
  const reunions = async () =>
    (await api<{ item: { title: string; phase: string | null; rev: number }; meetingType: string }[]>(page, 'meetings.list', { projectId: project.id })).map((m) => [m.item.title, m.item.phase, m.meetingType, m.item.rev])
      .sort((x, y) => String(x[0]).localeCompare(String(y[0]))); // ordre de la liste : par date
  const avant = await reunions();
  expect(avant).toEqual([['Point d’équipe existant', 'lancement', 'point_equipe', avant[0]![3]]]);

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Projet existant fictif' }).click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.locator('.meetings-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const planifier = page.getByRole('dialog', { name: 'Planifier une réunion' });
  const prevue = planifier.getByLabel('Réunion prévue par la méthode');
  // Le champ apparaît (réunion de départ sans étape : étape courante), « Aucune » par défaut.
  await expect(prevue.locator('option')).toHaveText(['Aucune : nouvelle réunion', 'Comité de lancement — étape courante du projet']);
  await expect(prevue).toHaveValue('');
  await prevue.selectOption({ label: 'Comité de lancement — étape courante du projet' });
  await expect(planifier.locator('#meetings-title')).toHaveValue('Comité de lancement');
  await prevue.selectOption({ label: 'Aucune : nouvelle réunion' });
  expect(await reunions()).toEqual(avant); // ouvrir, choisir, revenir : rien n'est créé ni modifié

  // Réunion libre : étape courante, type de réunion par défaut ; la réunion existante n'est pas modifiée.
  await planifier.locator('#meetings-title').fill('Point libre fictif');
  await planifier.getByRole('button', { name: 'Planifier' }).click();
  await expect(planifier).toBeHidden();
  expect(await reunions()).toEqual([avant[0], ['Point libre fictif', 'lancement', 'comite', expect.any(Number)]]); // ordre alphabétique
  // Toujours proposée (aucun « ne plus proposer » : choix de la session, à confirmer).
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await expect(planifier.getByLabel('Réunion prévue par la méthode').locator('option')).toHaveCount(2);
  await app.close();
});
