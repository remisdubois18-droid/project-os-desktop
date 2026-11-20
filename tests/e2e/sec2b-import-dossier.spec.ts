/**
 * Tranche SEC-2b (chantier `sec-fuites-modules`, UC-06 ; REV-DO-3 c « un dossier = ligne Import », e « boutons
 * absents ») — écran d'import d'un dossier dans l'application assemblée, en espace d'équipe :
 * 1. Bruno (Contributeur : ligne Documents sans ligne Import) : « Importer des documents… » absent ; l'administrateur et
 *    Rita (lignes Documents et Import) le voient ;
 * 2. droit du lot retiré pendant que l'écran est ouvert : clic sur « Importer » → refus clair, aucun document créé ;
 * 3. droit du lot retiré pendant l'import (entre le 1er et le 2e fichier) : l'écran relit les droits avant chaque
 *    fichier et s'arrête — 1 seul document créé (reprise R3), resté sans lot comme tout document déjà créé par l'import ;
 *    compte rendu « lot non enregistré » qui le nomme ; plus de bouton d'import ; « Relister les fichiers » : le document
 *    créé est reconnu, non coché → aucun doublon ; second import : la ligne du lot dit seulement « Déjà présent dans le
 *    projet. » (ni référence ni titre, relecture 3), le détail DOC-1 « Budget » n'est affiché qu'à l'écran ;
 * 4. ligne Documents retirée pendant l'appel du 2e fichier : « Annuler » est désactivé pendant l'import (reprise R4) ;
 *    refus du noyau, import arrêté, lot tracé, refus rappelé au compte rendu.
 * Second essai, écran quitté (navigation) pendant l'appel retenu du 2e fichier :
 * 5. même compte : le démontage arrête la boucle (aucun 3e `documents.importFile`), lot des 2 documents enregistré ;
 * 6. compte changé (Rita) pendant cet appel : refus `account_changed`, lot non enregistré, le document déjà créé reste
 *    sans lot ; rappel à la réouverture de l'écran d'import du projet, au seul compte du clic (pas à Rita), jusqu'à
 *    « J'ai pris note ».
 * Le retrait d'un droit « pendant l'import » est fait par le noyau réel (changement de rôle par l'administrateur), au
 * moment exact où l'écran envoie son 2e `documents.importFile` (appel en vol) ou juste après son 1er (entre deux
 * fichiers) : le canal IPC du processus principal est enveloppé pour ce seul essai (aucun appel n'est simulé ni sa
 * réponse remplacée).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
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

const WS = { kind: 'workspace' } as const;
const readAll = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const write = (group: string) => ({ grant: { kind: 'group', group, nature: 'write' }, scope: WS });

type Step = { method: string; params?: unknown } | { setRole: string; permissions: unknown[] };

/**
 * Fait, dans le processus principal et d'un seul tenant, des appels au nom de l'administrateur (`owner`), puis reprend
 * le compte `back` : l'écran ne voit pas l'administrateur (son onglet et son état restent), seulement les notifications.
 * `when: 'second-file'` : le faire au moment où l'écran envoie son 2e `documents.importFile` (l'appel part ensuite tel
 * quel ; une seule fois) ; `hold` : attendre d'abord `__posRelease()` (l'import reste en cours). `when: 'after-first-file'` :
 * le faire juste après l'exécution du 1er `documents.importFile`, avant sa réponse (l'écran le voit avant le fichier
 * suivant). Rend les résultats des appels (`when: 'now'`).
 */
async function asOwner(
  app: ElectronApplication,
  ids: { owner: string; back: string },
  steps: Step[],
  when: 'now' | 'second-file' | 'after-first-file' = 'now',
  hold = false,
): Promise<unknown[]> {
  return app.evaluate(
    async ({ ipcMain, BrowserWindow }, { ids, steps, when, hold }) => {
      type Handler = (event: unknown, payload: { method: string; params?: unknown }) => Promise<{ ok: boolean; data?: unknown; error?: { message: string } }>;
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })._invokeHandlers;
      const original = handlers.get('pos:invoke')!;
      const run = async (event: unknown) => {
        const out: unknown[] = [];
        const one = async (method: string, params?: unknown) => {
          const r = await original(event, { method, params });
          if (!r.ok) throw new Error(`${method} : ${r.error?.message}`);
          return r.data;
        };
        await one('access.selectAccount', { accountId: ids.owner });
        for (const step of steps) {
          if ('setRole' in step) {
            const role = ((await one('access.roles')) as { id: string; rev: number }[]).find((r) => r.id === step.setRole)!;
            out.push(await one('access.updateRole', { id: role.id, rev: role.rev, permissions: step.permissions }));
          } else out.push(await one(step.method, step.params));
        }
        await one('access.selectAccount', { accountId: ids.back });
        return out;
      };
      // Événement factice : le gestionnaire lit `sender.id` (garde de la fenêtre principale, SCR-E4) et `senderFrame`.
      if (when === 'now') return run({ sender: BrowserWindow.getAllWindows()[0]!.webContents, senderFrame: BrowserWindow.getAllWindows()[0]!.webContents.mainFrame });
      let files = 0;
      ipcMain.removeHandler('pos:invoke');
      ipcMain.handle('pos:invoke', async (event, payload: { method: string; params?: unknown }) => {
        if (payload?.method !== 'documents.importFile') return original(event, payload);
        ++files;
        if (when === 'after-first-file' && files === 1) {
          const r = await original(event, payload);
          ipcMain.removeHandler('pos:invoke');
          ipcMain.handle('pos:invoke', original as never);
          await run(event);
          return r;
        }
        if (when === 'second-file' && files === 2) {
          ipcMain.removeHandler('pos:invoke');
          ipcMain.handle('pos:invoke', original as never);
          if (hold) await new Promise<void>((resolve) => ((globalThis as unknown as { __posRelease: () => void }).__posRelease = resolve));
          await run(event);
        }
        return original(event, payload);
      });
      return [];
    },
    { ids, steps, when, hold },
  );
}

test('import d’un dossier : bouton absent sans droit, refus sans création, compte rendu exact, aucun doublon', async () => {
  const s = sandbox();
  const docs = join(s.root, 'Dossier projet');
  mkdirSync(docs);
  for (const name of ['Note de cadrage.txt', 'Planning.txt', 'Budget.txt']) writeFileSync(join(docs, name), `Contenu de ${name}`);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  await api(page, 'methods.importDefinition', { definition: documentsSimpleMethod() });
  const projects = [] as { id: string }[];
  for (const name of ['Alpha', 'Beta', 'Gamma']) projects.push(await api<{ id: string }>(page, 'projects.create', { name, methodKey: 'exemple.simple_documents' }));
  // Compte du propriétaire : son nom est celui de l'utilisateur du système (root dans le conteneur, runneradmin sur l'ouvrier
  // Windows de la recette, run 43733136882) : lu, jamais écrit en dur (D-231).
  const ownerAccount = (await api<{ currentAccount: { id: string; name: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  const owner = ownerAccount.id;
  await sansCodeSurCePoste(page);
  const bruno = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bruno' });
  const contributeur = await api<{ id: string }>(page, 'access.createRole', { name: 'Contributeur', fromPreset: 'contributeur' });
  await api(page, 'access.assign', { accountId: bruno.id, roleId: contributeur.id, scope: WS });
  const rita = await api<{ id: string }>(page, 'access.createAccount', { name: 'Rita' });
  const ritaRole = await api<{ id: string; rev: number }>(page, 'access.createRole', { name: 'Rôle de Rita', permissions: [readAll, write('documents'), write('imports')] });
  await api(page, 'access.assign', { accountId: rita.id, roleId: ritaRole.id, scope: WS });
  const ids = { owner, back: rita.id };
  const ritaWrites = (writes: string[]): Step => ({ setRole: ritaRole.id, permissions: [readAll, ...writes.map(write)] });
  const openImports = async (project: string) => {
    await page.locator('.sidebar-sub').getByRole('button', { name: project }).click();
    await ongletProjet(page, 'Imports');
    await expect(page.getByRole('button', { name: 'Importer un fichier…' })).toBeVisible();
  };
  const listFolder = async () => {
    await page.getByRole('button', { name: 'Importer des documents…' }).click();
    await stubOpenDialog(app, docs);
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(page.locator('tr[data-file="Budget.txt"]')).toBeVisible();
  };
  /** Documents et lots du projet, lus par l'administrateur sans que l'écran de Rita change. */
  const documentsOf = async (projectId: string) => {
    const [items, batches] = (await asOwner(app, ids, [
      { method: 'items.list', params: { projectId } },
      { method: 'imports.list', params: { projectId } },
    ])) as [{ ref: string }[], unknown[]];
    return { refs: items.map((i) => i.ref), batches: batches.length };
  };
  const selectAccount = async (id: string, name: string) => {
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };

  // 1. Bouton absent pour Bruno ; présent pour l'administrateur et pour Rita.
  await selectAccount(bruno.id, 'Bruno');
  await openImports('Alpha');
  await expect(page.getByRole('button', { name: 'Importer des documents…' })).toHaveCount(0);
  await selectAccount(owner, ownerAccount.name);
  await openImports('Alpha');
  await expect(page.getByRole('button', { name: 'Importer des documents…' })).toBeVisible();
  await selectAccount(rita.id, 'Rita');
  await openImports('Alpha');
  await expect(page.getByRole('button', { name: 'Importer des documents…' })).toBeVisible();

  // 2. Droit du lot retiré pendant que l'écran est ouvert : refus clair au clic, rien de créé.
  await listFolder();
  await asOwner(app, ids, [ritaWrites(['documents'])]);
  await page.getByRole('button', { name: 'Importer 3 documents' }).click();
  await expect(page.getByRole('alert')).toContainText('Import refusé : votre compte n’a pas la permission « Enregistrer des documents importés »');
  await expect(page.getByRole('alert')).toContainText('Aucun document n’a été créé.');
  expect(await documentsOf(projects[0]!.id)).toEqual({ refs: [], batches: 0 });
  await page.getByRole('button', { name: 'Annuler' }).click();
  // Sans le droit du lot, le bouton a disparu de l'onglet.
  await expect(page.getByRole('button', { name: 'Importer un fichier…' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importer des documents…' })).toHaveCount(0);

  // 3. Droit du lot retiré entre le 1er et le 2e fichier : arrêt avant le 2e (1 document créé), compte rendu exact, puis
  //    aucun doublon.
  await asOwner(app, ids, [ritaWrites(['documents', 'imports'])]);
  await openImports('Beta');
  await listFolder();
  await asOwner(app, ids, [ritaWrites(['documents'])], 'after-first-file');
  await page.getByRole('button', { name: 'Importer 3 documents' }).click();
  const incomplete = page.getByTestId('imports-docs-incomplete');
  await expect(incomplete).toBeVisible();
  await expect(incomplete.getByRole('alert')).toContainText('Le lot d’import n’a pas été enregistré');
  await expect(incomplete.getByRole('alert')).toContainText('Import arrêté : votre compte n’a plus la permission « Enregistrer des documents importés »');
  await expect(page.getByTestId('imports-docs-created-count')).toHaveText('1 document a été créé et reste dans le projet, sans lot d’import qui le rattache :');
  await expect(page.getByTestId('imports-docs-created').locator('li')).toHaveText(['DOC-1 « Budget » (fichier Budget.txt)']);
  await expect(page.getByRole('button', { name: /^Importer \d/ })).toHaveCount(0);
  expect(await documentsOf(projects[1]!.id)).toEqual({ refs: ['DOC-1'], batches: 0 });
  // Le droit du lot revient (pour relire et constater l'absence de doublon) : nouvelle lecture ; le document créé est
  // reconnu et non coché, seuls les deux fichiers jamais importés le sont.
  await asOwner(app, ids, [ritaWrites(['documents', 'imports'])]);
  await page.getByRole('button', { name: 'Relister les fichiers' }).click();
  await expect(page.locator('tr[data-file="Budget.txt"]')).toContainText('Un document porte déjà ce titre : DOC-1');
  await expect(page.getByLabel('Importer Budget.txt')).not.toBeChecked();
  await expect(page.getByLabel('Importer Planning.txt')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Importer 2 documents' })).toBeEnabled();
  expect(await documentsOf(projects[1]!.id)).toEqual({ refs: ['DOC-1'], batches: 0 });
  // Second import : le fichier déjà présent est « ignoré » ; le lot ne cite pas le document (relecture 3), l'écran oui.
  await page.getByRole('button', { name: 'Importer 2 documents' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'document' })).toHaveText('2 documents importés, 1 ignoré, 0 en erreur.');
  await expect(page.getByTestId('imports-docs-matches').locator('li')).toHaveText(['Budget.txt : DOC-1 « Budget »']);
  const budgetRow = page.locator('tr', { hasText: 'Déjà présent dans le projet.' });
  await expect(budgetRow).toHaveCount(1);
  await expect(budgetRow).not.toContainText('DOC-1');
  await expect(budgetRow).not.toContainText('« Budget »');
  expect(await documentsOf(projects[1]!.id)).toEqual({ refs: ['DOC-1', 'DOC-2', 'DOC-3'], batches: 1 });
  await page.getByRole('button', { name: 'Fermer' }).click();

  // 4. Ligne Documents retirée entre le 1er et le 2e fichier : import arrêté, lot tracé, refus rappelé.
  await openImports('Gamma');
  await listFolder();
  await asOwner(app, ids, [ritaWrites(['imports'])], 'second-file', true);
  await page.getByRole('button', { name: 'Importer 3 documents' }).click();
  // Import en cours (2e fichier retenu) : « Annuler » est désactivé (R4), l'écran ne se ferme pas sur un import en cours.
  await expect(page.getByRole('button', { name: 'Annuler' })).toBeDisabled();
  await app.evaluate(async () => {
    const g = globalThis as unknown as { __posRelease?: () => void };
    while (!g.__posRelease) await new Promise((r) => setTimeout(r, 20));
    g.__posRelease();
  });
  await expect(page.getByRole('status').filter({ hasText: 'document importé' })).toHaveText('1 document importé, 1 ignoré, 1 en erreur.');
  await expect(page.getByRole('alert').first()).toContainText('Import arrêté après un refus');
  await expect(page.getByRole('button', { name: /^Importer \d/ })).toHaveCount(0);
  expect(await documentsOf(projects[2]!.id)).toEqual({ refs: ['DOC-1'], batches: 1 });
  await app.close();
});

test('import d’un dossier, écran quitté pendant l’import : boucle arrêtée au démontage ; documents sans lot rappelés au seul compte du clic', async () => {
  const s = sandbox();
  const docs = join(s.root, 'Dossier projet');
  mkdirSync(docs);
  for (const name of ['Note de cadrage.txt', 'Planning.txt', 'Budget.txt']) writeFileSync(join(docs, name), `Contenu de ${name}`);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  await api(page, 'methods.importDefinition', { definition: documentsSimpleMethod() });
  const projects = [] as { id: string }[];
  for (const name of ['Delta', 'Epsilon']) projects.push(await api<{ id: string }>(page, 'projects.create', { name, methodKey: 'exemple.simple_documents' }));
  // Compte du propriétaire : son nom est celui de l'utilisateur du système (root dans le conteneur, runneradmin sur l'ouvrier
  // Windows de la recette, run 43733136882) : lu, jamais écrit en dur (D-231).
  const ownerAccount = (await api<{ currentAccount: { id: string; name: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  const owner = ownerAccount.id;
  await sansCodeSurCePoste(page);
  const rita = await api<{ id: string }>(page, 'access.createAccount', { name: 'Rita' });
  const ritaRole = await api<{ id: string }>(page, 'access.createRole', { name: 'Rôle de Rita', permissions: [readAll, write('documents'), write('imports')] });
  await api(page, 'access.assign', { accountId: rita.id, roleId: ritaRole.id, scope: WS });
  const selectAccount = async (id: string, name: string) => {
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };
  const openImports = async (project: string) => {
    await page.locator('.sidebar-sub').getByRole('button', { name: project }).click();
    await ongletProjet(page, 'Imports');
    await expect(page.getByRole('button', { name: 'Importer un fichier…' })).toBeVisible();
  };
  const openFolderScreen = async () => {
    await page.getByRole('button', { name: 'Importer des documents…' }).click();
    await expect(page.getByRole('heading', { name: 'Importer des documents existants' })).toBeVisible();
  };
  const listFolder = async () => {
    await openFolderScreen();
    await stubOpenDialog(app, docs);
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(page.locator('tr[data-file="Budget.txt"]')).toBeVisible();
  };
  const documentsOf = async (projectId: string, back: string) => {
    const [items, batches] = (await asOwner(app, { owner, back }, [
      { method: 'items.list', params: { projectId } },
      { method: 'imports.list', params: { projectId } },
    ])) as [{ ref: string }[], unknown[]];
    return { refs: items.map((i) => i.ref), batches: batches.length };
  };
  /** Quitter l'écran par la navigation (sans dossier lu, l'écran n'a pas de bouton « Annuler »). */
  const leave = async () => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
  };
  /** Clic sur « Importer », 2e fichier retenu, écran quitté par la navigation, puis appel relâché. */
  const importThenLeave = async () => {
    await page.getByRole('button', { name: 'Importer 3 documents' }).click();
    await expect(page.getByRole('button', { name: 'Annuler' })).toBeDisabled();
    await app.evaluate(async () => {
      const g = globalThis as unknown as { __posRelease?: () => void };
      while (!g.__posRelease) await new Promise((r) => setTimeout(r, 20));
    });
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
    await app.evaluate(() => {
      const g = globalThis as unknown as { __posRelease?: () => void };
      const release = g.__posRelease!;
      delete g.__posRelease;
      release();
    });
  };

  // 5. Même compte : le démontage arrête la boucle avant le 3e fichier ; le lot des 2 documents créés est enregistré.
  await openImports('Delta');
  await listFolder();
  await asOwner(app, { owner, back: owner }, [], 'second-file', true);
  await importThenLeave();
  await expect.poll(() => documentsOf(projects[0]!.id, owner), { timeout: 15_000 }).toEqual({ refs: ['DOC-1', 'DOC-2'], batches: 1 });
  await page.waitForTimeout(500);
  expect(await documentsOf(projects[0]!.id, owner)).toEqual({ refs: ['DOC-1', 'DOC-2'], batches: 1 });
  // Lot enregistré : rien à rappeler.
  await openImports('Delta');
  await openFolderScreen();
  await expect(page.getByTestId('imports-docs-unrecorded')).toHaveCount(0);
  await leave();

  // 6. Compte changé (Rita) pendant l'appel retenu du 2e fichier : refusé, lot non enregistré, DOC-1 sans lot.
  await openImports('Epsilon');
  await listFolder();
  await asOwner(app, { owner, back: rita.id }, [], 'second-file', true);
  await importThenLeave();
  await expect(page.getByTestId('current-account')).toContainText('Rita');
  await expect.poll(() => documentsOf(projects[1]!.id, rita.id), { timeout: 15_000 }).toEqual({ refs: ['DOC-1'], batches: 0 });
  // Rappel à la réouverture, au compte du clic.
  await selectAccount(owner, ownerAccount.name);
  await openImports('Epsilon');
  await openFolderScreen();
  const reminder = page.getByTestId('imports-docs-unrecorded');
  await expect(reminder).toContainText('Un import précédent s’est arrêté après que l’écran a été quitté : 1 document a été créé et reste dans le projet, sans lot d’import qui le rattache :');
  await expect(reminder.getByRole('listitem')).toHaveText(['DOC-1 « Budget » (fichier Budget.txt)']);
  await expect(reminder).toContainText('jamais enregistré au nom d’un autre compte');
  await leave();
  // Jamais à un autre compte.
  await selectAccount(rita.id, 'Rita');
  await openImports('Epsilon');
  await openFolderScreen();
  await expect(page.getByRole('heading', { name: 'Importer des documents existants' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('imports-docs-unrecorded')).toHaveCount(0);
  await leave();
  // Toujours là pour le compte du clic, jusqu'à « J'ai pris note ».
  await selectAccount(owner, ownerAccount.name);
  await openImports('Epsilon');
  await openFolderScreen();
  await page.getByTestId('imports-docs-unrecorded').getByRole('button', { name: 'J’ai pris note' }).click();
  await expect(page.getByTestId('imports-docs-unrecorded')).toHaveCount(0);
  await leave();
  await openImports('Epsilon');
  await openFolderScreen();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('imports-docs-unrecorded')).toHaveCount(0);
  await app.close();
});
