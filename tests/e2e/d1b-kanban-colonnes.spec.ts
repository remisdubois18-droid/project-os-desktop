/**
 * D1B — colonnes du tableau Kanban à la souris réelle (glisser HTML5 natif) et au clavier (UC-16, UC-37, UC-42).
 * Étape 5 : le mode fixe réglable (renommer, masquer, réordonner) sur la Méthode simple et sur une méthode d'essai à passages
 * déclarés ; la méthode n'est jamais modifiée. Étapes 6 et 7 : voir les tests suivants du même fichier.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToColumn } from './helpers/kanban';

/** Appelle l'API du noyau comme l'écran (pont du processus de rendu). */
async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

/** Méthode d'essai publiée par l'API : la Méthode simple dont le flux des actions déclare ses passages. */
async function publishRulesMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'essai.regles',
    name: 'Méthode à passages déclarés',
  });
  const def = structuredClone(draft.definition);
  const wf = def.workflows.find((w) => w.key === 'action')!;
  wf.transitions = [
    { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
    { from: ['en_cours'], to: 'terminee', label: 'Terminer', commentRequired: true },
    { from: ['en_cours'], to: 'bloquee', label: 'Bloquer', conditions: [{ op: 'filled', field: 'responsable' }] },
  ];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

/** Espace + projet + `count` actions « Carte 1 »… ; ouvre l'onglet Kanban. `method` : libellé de la méthode à choisir. */
async function setup(s: Sandbox, projectName: string, count: number, method: RegExp = /Méthode simple/, prepare?: (page: Page) => Promise<void>) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Colonnes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Colonnes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie du glisser-déposer aux coordonnées.
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  if (prepare) await prepare(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await next.page.getByRole('tab', { name: 'Kanban' }).click();
  return next;
}

const order = (page: Page) => page.locator('.kanban-col').evaluateAll((els) => els.map((e) => (e as unknown as { dataset: Record<string, string> }).dataset.state));
const header = (page: Page, state: string) => page.locator(`.kanban-col[data-state="${state}"] .kanban-col-header > span`).first();
const cards = (page: Page, state: string) => page.locator(`.kanban-col[data-state="${state}"] .kanban-card .ref`).allTextContents();
const panel = (page: Page) => page.getByRole('dialog', { name: 'Colonnes du tableau' });
const openPanel = async (page: Page) => {
  await page.getByTestId('kanban-columns-open').click();
  await expect(panel(page)).toBeVisible();
};
const row = (page: Page, state: string) => panel(page).locator(`[data-col-row="${state}"]`);
const closePanel = async (page: Page) => {
  await panel(page).getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(panel(page)).toBeHidden();
};

test('mode fixe : bandeau, renommer, masquer, réordonner, revenir aux colonnes de la méthode ; la méthode n’est jamais modifiée', async () => {
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet colonnes', 4);
  const project = await api<{ project: { methodKey: string; methodVersion: string } }>(page, 'projects.get', { id: projectId });
  const methodBefore = await api<{ checksum: string }>(page, 'methods.get', { key: project.project.methodKey, version: project.project.methodVersion });
  const methodsBefore = JSON.stringify(await api(page, 'methods.list', {}));
  const [, , c3] = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  // « Annulée » reçoit une carte pour que son masquage soit un masquage de colonne non vide.
  await api(page, 'items.transition', { id: c3!.id, rev: c3!.rev, to: 'annulee' });
  await expect.poll(() => cards(page, 'annulee')).toEqual(['A-3']);

  // 1. Bandeau du mode et « Pourquoi ? ».
  const note = page.locator('.kanban-mode');
  await expect(note).toHaveAttribute('data-board-mode', 'fixed');
  await expect(note.getByTestId('kanban-mode-line')).toHaveText('Ces colonnes sont les étapes de votre méthode (« Méthode simple »).');
  await expect(page.getByTestId('kanban-mode-why')).toHaveCount(0);
  await note.getByRole('button', { name: 'Pourquoi ?' }).click();
  await expect(page.getByTestId('kanban-mode-why')).toContainText('Pour ce projet seulement');
  await shot(page, 'd1b-fixe-bandeau-pourquoi');
  await note.getByRole('button', { name: 'Pourquoi ?' }).click();
  await expect(page.getByTestId('kanban-mode-why')).toHaveCount(0);

  // 2. Renommer « En cours » : l'en-tête change, `data-state` ne change pas.
  await openPanel(page);
  await shot(page, 'd1b-fixe-fenetre-colonnes');
  await row(page, 'en_cours').getByRole('button', { name: /^Renommer/ }).click();
  await panel(page).getByLabel('Nom de la colonne').fill('Je m’en occupe');
  await panel(page).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(row(page, 'en_cours')).toContainText('(étape « En cours » de la méthode)');
  await closePanel(page);
  await expect(header(page, 'en_cours')).toHaveText('Je m’en occupe');
  await expect(page.locator('.kanban-col[data-state="en_cours"]')).toHaveCount(1);

  // 3. Masquer une colonne vide (sans confirmation), puis une colonne non vide (avec confirmation).
  await openPanel(page);
  await row(page, 'bloquee').getByRole('button', { name: /^Masquer/ }).click();
  await expect(page.locator('.kanban-col[data-state="bloquee"]')).toHaveCount(0);
  await expect(page.getByTestId('kanban-hidden-line')).toHaveText(/1 colonne masquée \(0 carte\)/);
  // La colonne de départ n'a pas de « Masquer » et dit pourquoi.
  await expect(row(page, 'a_faire').getByRole('button', { name: /^Masquer/ })).toHaveCount(0);
  await expect(row(page, 'a_faire')).toContainText('La colonne « À faire » reçoit les cartes nouvelles : elle ne peut pas être masquée.');
  await row(page, 'annulee').getByRole('button', { name: /^Masquer/ }).click();
  const confirm = panel(page).getByTestId('kanban-hide-confirm');
  await expect(confirm).toContainText('Masquer la colonne « Annulée » ? Sa carte reste dans le projet (liste, calendrier…)');
  await expect(page.locator('.kanban-col[data-state="annulee"]')).toHaveCount(1); // pas encore masquée
  await shot(page, 'd1b-fixe-masquer-confirmation');
  await confirm.getByRole('button', { name: 'Masquer' }).click();
  await expect(page.locator('.kanban-col[data-state="annulee"]')).toHaveCount(0);
  await closePanel(page);
  await expect(page.getByTestId('kanban-hidden-line')).toHaveText(/2 colonnes masquées \(1 carte\)/);
  await shot(page, 'd1b-fixe-colonnes-masquees');
  // La carte est toujours dans le projet.
  expect((await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-3')!.state).toBe('annulee');
  // « Afficher » rouvre la fenêtre, où chaque colonne masquée se réaffiche.
  await page.getByTestId('kanban-hidden-show').click();
  await row(page, 'bloquee').getByRole('button', { name: /^Afficher/ }).click();
  await expect(page.locator('.kanban-col[data-state="bloquee"]')).toHaveCount(1);
  await closePanel(page);
  await expect(page.getByTestId('kanban-hidden-line')).toHaveText(/1 colonne masquée \(1 carte\)/);

  // 4. Réordonner : « Terminée » avant « En cours » (elle monte de deux places), puis la deuxième colonne en première position.
  await openPanel(page);
  await row(page, 'terminee').getByRole('button', { name: /^Monter/ }).click();
  await expect.poll(() => order(page)).toEqual(['a_faire', 'en_cours', 'terminee', 'bloquee']);
  await expect(row(page, 'terminee').getByRole('button', { name: /^Monter/ })).toBeFocused();
  await row(page, 'terminee').getByRole('button', { name: /^Monter/ }).click();
  await expect.poll(() => order(page)).toEqual(['a_faire', 'terminee', 'en_cours', 'bloquee']);
  // Monter la deuxième colonne en première position : aucun message d'erreur.
  await row(page, 'terminee').getByRole('button', { name: /^Monter/ }).click();
  await expect.poll(() => order(page)).toEqual(['terminee', 'a_faire', 'en_cours', 'bloquee']);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await closePanel(page);

  // 5. Relance complète : même disposition (ordre, nom, colonnes masquées).
  ({ app, page } = await reopen(app, s, 'Projet colonnes'));
  await expect.poll(() => order(page)).toEqual(['terminee', 'a_faire', 'en_cours', 'bloquee']);
  await expect(header(page, 'en_cours')).toHaveText('Je m’en occupe');
  await expect(page.getByTestId('kanban-hidden-line')).toHaveText(/1 colonne masquée \(1 carte\)/);

  // 6. « Revenir aux colonnes de la méthode ».
  await openPanel(page);
  await panel(page).getByTestId('kanban-columns-reset').click();
  await expect(panel(page).getByTestId('kanban-reset-confirm')).toContainText('Aucune carte n’est modifiée.');
  await panel(page).getByTestId('kanban-reset-confirm').getByRole('button', { name: 'Revenir aux colonnes de la méthode' }).click();
  await expect.poll(() => order(page)).toEqual(['a_faire', 'en_cours', 'bloquee', 'terminee', 'annulee']);
  await closePanel(page);
  await expect(header(page, 'en_cours')).toHaveText('En cours');
  await expect(page.getByTestId('kanban-hidden-line')).toHaveCount(0);

  // 7. La méthode du projet est inchangée : même version, même empreinte, aucune version ni brouillon nés des réglages.
  const after = await api<{ project: { methodKey: string; methodVersion: string } }>(page, 'projects.get', { id: projectId });
  expect([after.project.methodKey, after.project.methodVersion]).toEqual([project.project.methodKey, project.project.methodVersion]);
  expect((await api<{ checksum: string }>(page, 'methods.get', { key: after.project.methodKey, version: after.project.methodVersion })).checksum).toBe(methodBefore.checksum);
  expect(JSON.stringify(await api(page, 'methods.list', {}))).toBe(methodsBefore);
  await app.close();
});

test('mode fixe : le glisser reste soumis aux règles de la méthode, colonne renommée ou déplacée', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet règles', 3, /Méthode à passages déclarés/, publishRulesMethod);
  await openPanel(page);
  await row(page, 'terminee').getByRole('button', { name: /^Renommer/ }).click();
  await panel(page).getByLabel('Nom de la colonne').fill('Fini');
  await panel(page).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(row(page, 'terminee')).toContainText('(étape « Terminée » de la méthode)');
  // « Terminée » passe en deuxième position : le tableau suit, les règles de la méthode restent celles de la méthode.
  await row(page, 'terminee').getByRole('button', { name: /^Monter/ }).click();
  await row(page, 'terminee').getByRole('button', { name: /^Monter/ }).click();
  await closePanel(page);
  await expect(header(page, 'terminee')).toHaveText('Fini');

  // Passage non déclaré (« À faire » → « Terminée ») : refusé, la notification cite le nom affiché suivi de l'étape de la méthode.
  await dragCardToColumn(page, 'A-1', 'terminee');
  const refusal = page.getByRole('alert').filter({ hasText: 'Cette étape n’est pas permise par votre méthode' });
  await expect(refusal).toContainText('A-1 ne peut pas passer de « À faire » à « Fini » (étape « Terminée » de la méthode) : votre méthode ne prévoit pas ce passage.');
  await expect(page.locator('.kanban-col[data-state="a_faire"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await shot(page, 'd1b-fixe-refus-nom-affiche');
  await refusal.getByRole('button', { name: 'Fermer la notification' }).click();

  // Passage permis, puis commentaire obligatoire (« En cours » → « Terminée » renommée « Fini »).
  await dragCardToColumn(page, 'A-1', 'en_cours');
  await expect(page.locator('.kanban-col[data-state="en_cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await dragCardToColumn(page, 'A-1', 'terminee');
  const reason = page.getByRole('dialog', { name: /A-1/ });
  await expect(reason).toContainText('Commentaire obligatoire');
  await reason.getByLabel('Commentaire obligatoire').fill('Livré et vérifié.');
  await reason.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('.kanban-col[data-state="terminee"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();

  // Condition non remplie (« En cours » → « Bloquée » exige un responsable) : refus avec les raisons de la méthode.
  await dragCardToColumn(page, 'A-2', 'en_cours');
  await expect(page.locator('.kanban-col[data-state="en_cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await dragCardToColumn(page, 'A-2', 'bloquee');
  const condition = page.getByRole('alert').filter({ hasText: 'ne peut pas passer à « Bloquée »' });
  await expect(condition).toContainText('Le champ « Responsable » doit être renseigné.');
  await expect(page.locator('.kanban-col[data-state="en_cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await app.close();
});

test('projet clôturé : le tableau reste lisible, aucune commande de réglage', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet clos', 2);
  await expect(page.getByTestId('kanban-columns-open')).toBeVisible();
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  // L'écran suit le changement de statut : lecture seule, le bandeau reste, les réglages disparaissent.
  await expect(page.getByTestId('kanban-columns-open')).toHaveCount(0);
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-board-mode', 'fixed');
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await expect(page.locator('.kanban-card[draggable="true"]')).toHaveCount(0);
  await app.close();
});
