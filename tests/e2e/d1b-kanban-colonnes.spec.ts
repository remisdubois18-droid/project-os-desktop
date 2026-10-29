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
import { applyHostedDisplay, dragCardToColumn, dragCardToPosition, START_COLUMN } from './helpers/kanban';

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
const header = (page: Page, state: string) => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[state] ?? state}"] .kanban-col-header > span`).first();
const cards = (page: Page, state: string) => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[state] ?? state}"] .kanban-card .ref`).allTextContents();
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
  await expect(header(page, 'Je m’en occupe')).toHaveText('Je m’en occupe');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"]')).toHaveCount(0);

  // 3. Masquer une colonne vide (sans confirmation), puis une colonne non vide (avec confirmation).
  await openPanel(page);
  await row(page, 'bloquee').getByRole('button', { name: /^Masquer/ }).click();
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"]')).toHaveCount(0);
  await expect(page.getByTestId('kanban-hidden-line')).toHaveText(/1 colonne masquée \(0 carte\)/);
  // La colonne de départ n'a pas de « Masquer » et dit pourquoi.
  await expect(row(page, 'a_faire').getByRole('button', { name: /^Masquer/ })).toHaveCount(0);
  await expect(row(page, 'a_faire')).toContainText('La colonne « À faire » reçoit les cartes nouvelles : elle ne peut pas être masquée.');
  await row(page, 'annulee').getByRole('button', { name: /^Masquer/ }).click();
  const confirm = panel(page).getByTestId('kanban-hide-confirm');
  await expect(confirm).toContainText('Masquer la colonne « Annulée » ? Sa carte reste dans le projet (liste, calendrier…)');
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(1); // pas encore masquée
  await shot(page, 'd1b-fixe-masquer-confirmation');
  await confirm.getByRole('button', { name: 'Masquer' }).click();
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(0);
  await closePanel(page);
  await expect(page.getByTestId('kanban-hidden-line')).toHaveText(/2 colonnes masquées \(1 carte\)/);
  await shot(page, 'd1b-fixe-colonnes-masquees');
  // La carte est toujours dans le projet.
  expect((await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-3')!.state).toBe('annulee');
  // « Afficher » rouvre la fenêtre, où chaque colonne masquée se réaffiche.
  await page.getByTestId('kanban-hidden-show').click();
  await row(page, 'bloquee').getByRole('button', { name: /^Afficher/ }).click();
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"]')).toHaveCount(1);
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
  await expect(header(page, 'Je m’en occupe')).toHaveText('Je m’en occupe');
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
  await expect(header(page, 'Fini')).toHaveText('Fini');

  // Passage non déclaré (« À faire » → « Terminée ») : refusé, la notification cite le nom affiché suivi de l'étape de la méthode.
  await dragCardToColumn(page, 'A-1', { name: 'Fini' });
  const refusal = page.getByRole('alert').filter({ hasText: 'Cette étape n’est pas permise par votre méthode' });
  await expect(refusal).toContainText('A-1 ne peut pas passer de « À faire » à « Fini » (étape « Terminée » de la méthode) : votre méthode ne prévoit pas ce passage.');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await shot(page, 'd1b-fixe-refus-nom-affiche');
  await refusal.getByRole('button', { name: 'Fermer la notification' }).click();

  // Passage permis, puis commentaire obligatoire (« En cours » → « Terminée » renommée « Fini »).
  await dragCardToColumn(page, 'A-1', { name: 'En cours' });
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await dragCardToColumn(page, 'A-1', { name: 'Fini' });
  const reason = page.getByRole('dialog', { name: /A-1/ });
  await expect(reason).toContainText('Commentaire obligatoire');
  await reason.getByLabel('Commentaire obligatoire').fill('Livré et vérifié.');
  await reason.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('.kanban-col[aria-label="Colonne Fini"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();

  // Condition non remplie (« En cours » → « Bloquée » exige un responsable) : refus avec les raisons de la méthode.
  await dragCardToColumn(page, 'A-2', { name: 'En cours' });
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await dragCardToColumn(page, 'A-2', { name: 'Bloquée' });
  const condition = page.getByRole('alert').filter({ hasText: 'ne peut pas passer à « Bloquée »' });
  await expect(condition).toContainText('Le champ « Responsable » doit être renseigné.');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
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

/* ----------------------------------------------------------------------------------------- Étape 6 : le mode libre */

/** Méthode d'essai publiée par l'API : la Méthode vierge dont le type n'a plus de flux (tableau sur des cartes sans étapes). */
async function publishFreeMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', {
    from: { key: 'builtin.blank', version: '1.0.0' },
    key: 'essai.libre',
    name: 'Tableau libre d’essai',
  });
  const def = structuredClone(draft.definition);
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

interface BoardOnWire {
  columns: { id: string; label: string }[];
  placements: { itemId: string; columnId: string }[];
}
const boardOf = (page: Page, projectId: string) => api<BoardOnWire>(page, 'board.get', { projectId, viewKey: 'kanban' });
const idOf = async (page: Page, projectId: string, label: string) => (await boardOf(page, projectId)).columns.find((c) => c.label === label)!.id;
const freeCols = (page: Page) => page.locator('.kanban-col').evaluateAll((els) => els.map((e) => (e as unknown as { dataset: Record<string, string> }).dataset.columnId));
const freeHeaders = (page: Page) => page.locator('.kanban-col .kanban-col-header > span:first-child').allTextContents();
const freeCards = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();
const rowOf = (page: Page, label: string) => panel(page).locator('.kanban-columns-row', { has: page.locator('strong', { hasText: new RegExp(`^${label}$`) }) });

test('mode libre : colonnes construites, départ rapide sans doublon, cartes rangées à une position, aucune étape écrite, clavier, retrait', async () => {
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet libre', 3, /Tableau libre d’essai/, publishFreeMethod);

  // 1. Tableau neuf : le mode, l'invite, une colonne provisoire « Cartes » qui porte les trois cartes.
  const note = page.locator('.kanban-mode');
  await expect(note).toHaveAttribute('data-board-mode', 'free');
  await expect(note.getByTestId('kanban-mode-line')).toHaveText('Tableau libre : vos colonnes, à votre idée.');
  await note.getByRole('button', { name: 'Pourquoi ?' }).click();
  await expect(page.getByTestId('kanban-mode-why')).toContainText('ne la marque ni « terminée » ni « en retard »');
  await shot(page, 'd1b-libre-vide');
  await note.getByRole('button', { name: 'Pourquoi ?' }).click();
  await expect(page.getByTestId('kanban-add-column')).toContainText('Ce tableau n’a pas encore de colonnes.');
  await expect(page.locator('.kanban-col')).toHaveCount(1);
  await expect(page.locator('.kanban-col[data-column-id=""] .kanban-col-header')).toContainText('Cartes');
  await expect(page.locator('.kanban-col[data-column-id=""] .kanban-card')).toHaveCount(3);
  await expect(page.locator('.kanban-col[data-state]')).toHaveCount(0);

  // 2. « Commencer avec… » : un seul appel (une seule ligne au Journal), même à deux clics rapprochés ; trois colonnes, pas six.
  await page.getByTestId('kanban-start-columns').dblclick();
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'En cours', 'Fait']);
  expect((await boardOf(page, projectId)).columns).toHaveLength(3);
  const history = await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 200 });
  expect(history.filter((e) => e.action === 'board.columnsAdded')).toHaveLength(1);
  expect(history.filter((e) => e.action === 'board.columnAdded')).toHaveLength(0);
  const todoId = await idOf(page, projectId, 'À faire');
  await expect.poll(() => freeCards(page, todoId)).toEqual(['A-1', 'A-2', 'A-3']);
  await expect(page.getByTestId('kanban-add-column')).not.toContainText('Ce tableau n’a pas encore de colonnes.');

  // 3. Ajouter « Idées » ; renommer « En cours » en « Je m’en occupe » ; mettre « Idées » en première position (flèches).
  await page.getByTestId('kanban-add-column-open').click();
  await page.getByLabel('Nom de la nouvelle colonne').fill('Idées');
  await page.getByLabel('Nom de la nouvelle colonne').press('Enter');
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'En cours', 'Fait', 'Idées']);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await openPanel(page);
  await expect(panel(page).getByRole('button', { name: 'Revenir aux colonnes de la méthode' })).toHaveCount(0);
  await rowOf(page, 'En cours').getByRole('button', { name: /^Renommer/ }).click();
  await panel(page).getByLabel('Nom de la colonne').fill('Je m’en occupe');
  await panel(page).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(rowOf(page, 'Je m’en occupe')).toBeVisible();
  for (let i = 0; i < 3; i++) await rowOf(page, 'Idées').getByRole('button', { name: /^Monter/ }).click();
  await expect.poll(() => freeHeaders(page)).toEqual(['Idées', 'À faire', 'Je m’en occupe', 'Fait']);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await shot(page, 'd1b-libre-fenetre-colonnes');
  await closePanel(page);
  // Les cartes sans placement sont dans la première colonne : « Idées ».
  const ideasId = await idOf(page, projectId, 'Idées');
  await expect.poll(() => freeCards(page, ideasId)).toEqual(['A-1', 'A-2', 'A-3']);

  // 4. Relance complète : même disposition.
  ({ app, page } = await reopen(app, s, 'Projet libre'));
  await expect.poll(() => freeHeaders(page)).toEqual(['Idées', 'À faire', 'Je m’en occupe', 'Fait']);
  await expect.poll(() => freeCards(page, ideasId)).toEqual(['A-1', 'A-2', 'A-3']);

  // 5. Glisser une carte dans « Je m’en occupe », à une position précise ; aucune étape n'est écrite.
  const doingId = await idOf(page, projectId, 'Je m’en occupe');
  await dragCardToPosition(page, 'A-1', { id: doingId, bottom: true });
  await expect.poll(() => freeCards(page, doingId)).toEqual(['A-1']);
  await dragCardToPosition(page, 'A-2', { id: doingId, before: 'A-1' }, async () => {
    await expect(page.locator('.kanban-card[data-drop]')).toHaveCount(1);
    await shot(page, 'd1b-libre-glisser-position');
  });
  await expect.poll(() => freeCards(page, doingId)).toEqual(['A-2', 'A-1']);
  const items = await api<{ ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  for (const ref of ['A-1', 'A-2']) expect(items.find((i) => i.ref === ref)).toMatchObject({ state: null, rev: 1 });
  // Dans la même colonne : un simple changement de place (aucun placement écrit).
  await dragCardToPosition(page, 'A-1', { id: doingId, before: 'A-2' });
  await expect.poll(() => freeCards(page, doingId)).toEqual(['A-1', 'A-2']);
  await shot(page, 'd1b-libre-garni');
  // Relance : même place.
  ({ app, page } = await reopen(app, s, 'Projet libre'));
  await expect.poll(() => freeCards(page, doingId)).toEqual(['A-1', 'A-2']);
  await expect.poll(() => freeCards(page, ideasId)).toEqual(['A-3']);

  // 6. Clavier : Alt + → passe la carte à la colonne voisine, en bas ; le focus reste dessus, la zone d'état annonce.
  const doneId = await idOf(page, projectId, 'Fait');
  await page.locator('.kanban-card[data-item-ref="A-2"] .kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(() => freeCards(page, doneId)).toEqual(['A-2']);
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] .kanban-card-open')).toBeFocused();
  await expect(page.getByTestId('kanban-live')).toHaveText('A-2 est maintenant en position 1 sur 1 dans « Fait ».');
  expect((await api<{ ref: string; state: string | null }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-2')!.state).toBeNull();

  // 7. Ajout rapide dans une colonne libre : la carte est créée puis rangée dans la colonne visée, sans étape.
  await page.locator(`.kanban-col[data-column-id="${doneId}"]`).getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Carte rapide');
  await page.getByLabel('Titre de la carte').press('Enter');
  await expect(page.locator(`.kanban-col[data-column-id="${doneId}"] .kanban-card`)).toHaveCount(2);
  const quick = (await api<{ ref: string; title: string; state: string | null }[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Carte rapide')!;
  expect(quick.state).toBeNull();
  await page.getByLabel('Titre de la carte').press('Escape');

  // 8. Retrait : la première colonne est refusée avec sa phrase ; une colonne non vide demande où vont ses cartes.
  await openPanel(page);
  await rowOf(page, 'Idées').getByRole('button', { name: /^Retirer/ }).click();
  await expect(panel(page).getByTestId('kanban-remove-refused')).toHaveText('La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.');
  await rowOf(page, 'Fait').getByRole('button', { name: /^Retirer/ }).click();
  const ask = panel(page).getByTestId('kanban-remove-confirm');
  await expect(ask).toContainText('La colonne « Fait » contient 2 cartes. Où les mettre ?');
  await ask.getByLabel('Mettre les cartes dans').selectOption({ label: 'À faire' });
  await shot(page, 'd1b-libre-retrait-colonne-non-vide');
  await ask.getByRole('button', { name: 'Retirer la colonne' }).click();
  await expect.poll(() => freeHeaders(page)).toEqual(['Idées', 'À faire', 'Je m’en occupe']);
  await closePanel(page);
  const todoNow = await idOf(page, projectId, 'À faire');
  expect((await freeCards(page, todoNow)).sort()).toEqual([quick.ref, 'A-2'].sort());

  // 9. Historique du projet : « Carte placée… » lisible.
  await page.getByRole('tab', { name: 'Historique' }).click();
  await expect(page.getByText('A-1 placée dans « Je m’en occupe »').first()).toBeVisible();
  await shot(page, 'd1b-libre-historique');
  await app.close();
});

test('mode libre : projet clôturé, aucune commande de colonne, cartes non déplaçables', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Libre clos', 2, /Tableau libre d’essai/, publishFreeMethod);
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'À faire', rank: 'G' }, { label: 'Fait', rank: 'P' }] });
  await expect(page.locator('.kanban-col')).toHaveCount(2);
  await expect(page.getByTestId('kanban-columns-open')).toBeVisible();
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  await expect(page.getByTestId('kanban-columns-open')).toHaveCount(0);
  await expect(page.getByTestId('kanban-add-column')).toHaveCount(0);
  await expect(page.locator('.kanban-add')).toHaveCount(0);
  await expect(page.locator('.kanban-card[draggable="true"]')).toHaveCount(0);
  await app.close();
});

/* ------------------------------------------------------------------------------------------ Étape 7 : regrouper */

test('regrouper « Annulée » avec « Terminée » : une carte garde son étape, un dépôt venu d’ailleurs prend l’étape de l’hôte, défaire', async () => {
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet regroupé', 3);
  const cardsOfProject = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const byRef = (ref: string) => cardsOfProject.find((c) => c.ref === ref)!;
  await api(page, 'items.transition', { id: byRef('A-1').id, rev: byRef('A-1').rev, to: 'terminee' });
  await api(page, 'items.transition', { id: byRef('A-2').id, rev: byRef('A-2').rev, to: 'annulee' });
  await expect.poll(() => cards(page, 'terminee')).toEqual(['A-1']);
  await expect.poll(() => cards(page, 'annulee')).toEqual(['A-2']);
  // « Bloquée » est masquée : à 1024 px de large, le tableau garde ainsi trois colonnes atteignables à la souris.
  await api(page, 'board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'bloquee', hidden: true });
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"]')).toHaveCount(0);

  // 1. Regrouper : la fenêtre propose les colonnes qui peuvent accueillir (jamais la colonne elle-même), dit ce qui se passe.
  await openPanel(page);
  await row(page, 'annulee').getByRole('button', { name: /^Regrouper avec/ }).click();
  const merge = panel(page).getByTestId('kanban-merge-confirm');
  const options = await merge.getByLabel('Regrouper avec la colonne').locator('option').allTextContents();
  expect(options).not.toContain('Annulée');
  expect(options).toContain('Terminée');
  await merge.getByLabel('Regrouper avec la colonne').selectOption({ label: 'Terminée' });
  await expect(merge).toContainText('Regrouper « Annulée » avec « Terminée » : les cartes des deux étapes s’affichent dans une seule colonne.');
  await merge.getByRole('button', { name: 'Regrouper' }).click();
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(0);
  // Ni chaîne ni cycle à l'écran : l'hôte ne se regroupe plus, et la colonne regroupée n'est plus proposée comme hôte.
  await expect(row(page, 'terminee').getByRole('button', { name: /^Regrouper avec/ })).toHaveCount(0);
  await expect(row(page, 'annulee').getByRole('button', { name: /^Défaire le regroupement/ })).toBeVisible();
  await row(page, 'en_cours').getByRole('button', { name: /^Regrouper avec/ }).click();
  expect(await panel(page).getByTestId('kanban-merge-confirm').getByLabel('Regrouper avec la colonne').locator('option').allTextContents()).not.toContain('Annulée');
  await panel(page).getByTestId('kanban-merge-confirm').getByRole('button', { name: 'Annuler' }).click();
  await closePanel(page);

  // 2. Une seule colonne montre les deux étapes ; chaque carte garde son étape visible (une carte annulée reste lisible comme annulée).
  await expect.poll(() => cards(page, 'terminee')).toEqual(['A-1', 'A-2']);
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Étape « Terminée »');
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-testid="kanban-card-step"]')).toHaveText('Étape « Annulée »');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] [data-testid="kanban-card-step"]')).toHaveCount(0);
  await shot(page, 'd1b-fixe-colonne-regroupee');

  // 3. Dépôt dans la colonne où la carte est déjà affichée : un simple changement de place, jamais un passage d'étape.
  const before = await api<{ ref: string; state: string; rev: number }[]>(page, 'items.list', { projectId });
  await dragCardToPosition(page, 'A-2', { name: 'Terminée', before: 'A-1' });
  await expect.poll(() => cards(page, 'terminee')).toEqual(['A-2', 'A-1']);
  const after = await api<{ ref: string; state: string; rev: number }[]>(page, 'items.list', { projectId });
  expect(after.find((i) => i.ref === 'A-2')).toMatchObject({ state: 'annulee', rev: before.find((i) => i.ref === 'A-2')!.rev });
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-testid="kanban-card-step"]')).toHaveText('Étape « Annulée »');

  // 4. Un dépôt d'une carte venue d'une autre colonne affichée donne l'étape de l'hôte (avec les règles de la méthode).
  await dragCardToColumn(page, 'A-3', { name: 'Terminée' });
  await expect.poll(() => cards(page, 'terminee')).toContain('A-3');
  expect((await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-3')!.state).toBe('terminee');
  await expect(page.locator('.kanban-card[data-item-ref="A-3"] [data-testid="kanban-card-step"]')).toHaveText('Étape « Terminée »');

  // 5. Relance : le regroupement est conservé ; « Défaire » rend les deux colonnes.
  ({ app, page } = await reopen(app, s, 'Projet regroupé'));
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(0);
  await expect.poll(() => cards(page, 'terminee')).toHaveLength(3);
  await openPanel(page);
  await row(page, 'annulee').getByRole('button', { name: /^Défaire le regroupement/ }).click();
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(1);
  await closePanel(page);
  await expect.poll(() => cards(page, 'annulee')).toEqual(['A-2']);
  await expect(page.locator('[data-testid="kanban-card-step"]')).toHaveCount(0);
  await app.close();
});

test('regrouper : un dépôt vers l’hôte que la méthode refuse depuis l’étape d’origine est refusé et expliqué', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet regroupé règles', 2, /Méthode à passages déclarés/, publishRulesMethod);
  await api(page, 'board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'bloquee', hidden: true });
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"]')).toHaveCount(0);
  await openPanel(page);
  await row(page, 'annulee').getByRole('button', { name: /^Regrouper avec/ }).click();
  await panel(page).getByTestId('kanban-merge-confirm').getByLabel('Regrouper avec la colonne').selectOption({ label: 'Terminée' });
  await panel(page).getByTestId('kanban-merge-confirm').getByRole('button', { name: 'Regrouper' }).click();
  await closePanel(page);
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(0);
  // « À faire » → « Terminée » n'est pas déclaré : le dépôt dans la colonne regroupée est refusé, la carte reste en place.
  await dragCardToColumn(page, 'A-1', { name: 'Terminée' });
  await expect(page.getByRole('alert').filter({ hasText: 'Cette étape n’est pas permise par votre méthode' })).toContainText('A-1 ne peut pas passer de « À faire » à « Terminée »');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await app.close();
});

test('regrouper : Alt + flèche et ajout rapide vers la colonne regroupée donnent l’étape de l’hôte, au clavier seul', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet regroupé clavier', 2);
  await api(page, 'board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'annulee', mergedInto: 'terminee' });
  await expect(page.locator('.kanban-col[aria-label="Colonne Annulée"]')).toHaveCount(0);
  const card = page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open');
  await card.focus();
  for (const next of ['en_cours', 'bloquee', 'terminee']) {
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(() => cards(page, next)).toContain('A-1');
    await expect(card).toBeFocused();
  }
  await expect(page.getByTestId('kanban-live')).toHaveText('A-1 est maintenant en position 1 sur 1 dans « Terminée ».');
  expect((await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-1')!.state).toBe('terminee');
  // Ajout rapide dans la colonne regroupée : la carte est créée puis passe à l'étape de l'hôte.
  await page.locator('.kanban-col[aria-label="Colonne Terminée"]').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Carte rapide');
  await page.getByLabel('Titre de la carte').press('Enter');
  await expect(page.locator('.kanban-col[aria-label="Colonne Terminée"] .kanban-card')).toHaveCount(2);
  expect((await api<{ title: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Carte rapide')!.state).toBe('terminee');
  await app.close();
});

/* --------------------------------------------------------------------------- Étape 8 : méthode fournie « Tableau libre » */

test('méthode fournie « Tableau libre » : un projet neuf montre un tableau libre vide et fonctionne de bout en bout, sans méthode d’essai', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Libre fourni');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Libre fourni'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  // La méthode fournie est proposée avec sa description claire ; aucune méthode d'essai n'a été publiée.
  await expect(page.getByRole('radio', { name: /Tableau libre/ })).toBeVisible();
  await expect(page.getByText('Des cartes rangées dans des colonnes que vous créez ; aucune étape imposée.')).toBeVisible();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet tableau libre');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText(/Tableau libre · v1\.0\.0/)).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === 'Projet tableau libre')!.id;

  // Tableau libre vide : le mode, l'invite, une colonne provisoire sans carte.
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-board-mode', 'free');
  await expect(page.getByTestId('kanban-add-column')).toContainText('Ce tableau n’a pas encore de colonnes.');
  await expect(page.locator('.kanban-col')).toHaveCount(1);
  await shot(page, 'd1b-methode-tableau-libre-vide');

  // Des cartes (type « Carte », préfixe C), puis « Commencer avec… ».
  for (const title of ['Idée 1', 'Idée 2', 'Idée 3']) await api(page, 'items.create', { projectId, typeKey: 'carte', title });
  await expect(page.locator('.kanban-col[data-column-id=""] .kanban-card')).toHaveCount(3);
  await page.getByTestId('kanban-start-columns').click();
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'En cours', 'Fait']);
  const todoId = await idOf(page, projectId, 'À faire');
  const doingId = await idOf(page, projectId, 'En cours');
  await expect.poll(() => freeCards(page, todoId)).toEqual(['C-1', 'C-2', 'C-3']);
  await dragCardToPosition(page, 'C-1', { id: doingId, bottom: true });
  await expect.poll(() => freeCards(page, doingId)).toEqual(['C-1']);
  const items = await api<{ ref: string; state: string | null; rev: number }[]>(page, 'items.list', { projectId });
  expect(items.find((i) => i.ref === 'C-1')).toMatchObject({ state: null, rev: 1 });

  // Relance complète : mêmes colonnes, même place.
  ({ app, page } = await reopen(app, s, 'Projet tableau libre'));
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'En cours', 'Fait']);
  await expect.poll(() => freeCards(page, doingId)).toEqual(['C-1']);

  // Le tableau de bord n'a aucun encart d'avancement ni de retards.
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await expect(page.getByText('Dernières modifications')).toBeVisible();
  await expect(page.getByText(/Avancement|En retard/)).toHaveCount(0);
  await shot(page, 'd1b-methode-tableau-libre-tableau-de-bord');
  await app.close();
});
