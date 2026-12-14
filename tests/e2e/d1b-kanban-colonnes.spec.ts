/**
 * D1B — colonnes du tableau Kanban à la souris réelle (glisser HTML5 natif) et au clavier (UC-16, UC-37, UC-42).
 * K-LIBRE : les colonnes sont libres sur tous les projets ; le mode fixe (colonnes = étapes réglables), « Masquer » et
 * « Regrouper » n'existent plus, leurs essais sont remplacés par leur contraire (journal de la fiche K-LIBRE, étape 3b). Restent :
 * le projet à étapes et ses colonnes de départ, les colonnes construites d'un tableau sans étapes, le projet clôturé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { kanbanSansStatut, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToColumn, dragCardToPosition, START_COLUMN } from './helpers/kanban';
import { boardMenuEntries, openColumnsPanel } from './helpers/tl2-menus';
import { ongletProjet } from './helpers/onglets-projet';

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

/** Espace + projet + `count` actions « Carte 1 »… ; ouvre l'onglet Kanban. `method` : libellé de la méthode à choisir. */
async function setup(s: Sandbox, projectName: string, count: number, method: RegExp = /Méthode simple/, prepare?: (page: Page) => Promise<void>) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Colonnes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Colonnes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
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
  await kanbanSansStatut(page, projectId); // ces essais portent sur le rangement libre (K-LIBRE)
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await ongletProjet(next.page, 'Kanban');
  return next;
}

const cards = (page: Page, state: string) => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[state] ?? state}"] .kanban-card .ref`).allTextContents();
const panel = (page: Page) => page.getByRole('dialog', { name: 'Colonnes du tableau' });
const openPanel = async (page: Page) => {
  await openColumnsPanel(page); // TL2 : la porte est l'entrée « Colonnes… » du menu du tableau
  await expect(panel(page)).toBeVisible();
};
const closePanel = async (page: Page) => {
  await panel(page).getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(panel(page)).toBeHidden();
};

test('projet à étapes : colonnes de départ libres — ligne du tableau, renommer et déplacer une colonne, ni Masquer ni Regrouper, la méthode n’est jamais modifiée', async () => {
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet colonnes', 4);
  const project = await api<{ project: { methodKey: string; methodVersion: string } }>(page, 'projects.get', { id: projectId });
  const methodBefore = await api<{ checksum: string }>(page, 'methods.get', { key: project.project.methodKey, version: project.project.methodVersion });
  const methodsBefore = JSON.stringify(await api(page, 'methods.list', {}));

  // 1. Ligne du tableau et « Pourquoi ? » : les colonnes sont à vous, le tableau ne change ni l'étape ni l'avancement.
  const note = page.locator('.kanban-mode');
  await expect(note.getByTestId('kanban-mode-line')).toHaveText('Vos colonnes : à votre idée.');
  await expect(page.getByTestId('kanban-mode-why')).toHaveCount(0);
  await note.getByRole('button', { name: 'Pourquoi ?' }).click();
  await expect(page.getByTestId('kanban-mode-why')).toContainText('déplacer une carte ne change ni son statut, ni l’avancement du projet');
  await shot(page, 'd1b-fixe-bandeau-pourquoi');
  await note.getByRole('button', { name: 'Pourquoi ?' }).click();
  await expect(page.getByTestId('kanban-mode-why')).toHaveCount(0);
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);

  // 2. La fenêtre « Colonnes » : monter, descendre, renommer, retirer ; ni masquer, ni regrouper, ni retour aux colonnes de la méthode.
  await openPanel(page);
  await shot(page, 'd1b-fixe-fenetre-colonnes');
  for (const gone of [/^Masquer/, /^Afficher/, /^Regrouper/, /^Revenir aux colonnes de la méthode/]) await expect(panel(page).getByRole('button', { name: gone })).toHaveCount(0);
  await rowOf(page, 'En cours').getByRole('button', { name: /^Renommer/ }).click();
  await panel(page).getByLabel('Nom de la colonne').fill('Je m’en occupe');
  await panel(page).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(rowOf(page, 'Je m’en occupe')).toBeVisible();
  for (let i = 0; i < 2; i++) await rowOf(page, 'Terminée').getByRole('button', { name: /^Monter/ }).click();
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'Terminée', 'Je m’en occupe', 'Bloquée', 'Annulée']);
  await expect(rowOf(page, 'Terminée').getByRole('button', { name: /^Monter/ })).toBeFocused();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await closePanel(page);

  // 3. Une carte rangée dans la colonne renommée garde son étape (écrite en texte sur la carte) ; relance : même disposition.
  await dragCardToColumn(page, 'A-1', { name: 'Je m’en occupe' });
  await expect(page.locator('.kanban-col[aria-label="Colonne Je m’en occupe"] .kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  ({ app, page } = await reopen(app, s, 'Projet colonnes'));
  await expect.poll(() => freeHeaders(page)).toEqual(['À faire', 'Terminée', 'Je m’en occupe', 'Bloquée', 'Annulée']);
  await expect.poll(() => cards(page, 'Je m’en occupe')).toEqual(['A-1']);

  // 4. La méthode du projet est inchangée : même version, même empreinte, aucune version ni brouillon nés des réglages.
  const after = await api<{ project: { methodKey: string; methodVersion: string } }>(page, 'projects.get', { id: projectId });
  expect([after.project.methodKey, after.project.methodVersion]).toEqual([project.project.methodKey, project.project.methodVersion]);
  expect((await api<{ checksum: string }>(page, 'methods.get', { key: after.project.methodKey, version: after.project.methodVersion })).checksum).toBe(methodBefore.checksum);
  expect(JSON.stringify(await api(page, 'methods.list', {}))).toBe(methodsBefore);
  await app.close();
});

test('projet clôturé : le tableau reste lisible, aucune commande de réglage', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet clos', 2);
  expect(await boardMenuEntries(page)).toContain('Colonnes…');
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  // L'écran suit le changement de statut : lecture seule, la ligne du tableau reste, les réglages disparaissent.
  await expect(page.getByTestId('kanban-columns-open')).toHaveCount(0);
  expect(await boardMenuEntries(page)).not.toContain('Colonnes…'); // projet clos : l'entrée est absente (le menu garde l'historique)
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-board-mode', 'free');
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
  await expect(note.getByTestId('kanban-mode-line')).toHaveText('Vos colonnes : à votre idée.');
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
  // T6a (point 4) : « Idées » est devenue première, mais l'ancienne première (« À faire ») reste la colonne des cartes nouvelles : les cartes sans placement n'ont pas bougé.
  const ideasId = await idOf(page, projectId, 'Idées');
  await expect.poll(() => freeCards(page, todoId)).toEqual(['A-1', 'A-2', 'A-3']);
  expect(await freeCards(page, ideasId)).toEqual([]);

  // 4. Relance complète : même disposition.
  ({ app, page } = await reopen(app, s, 'Projet libre'));
  await expect.poll(() => freeHeaders(page)).toEqual(['Idées', 'À faire', 'Je m’en occupe', 'Fait']);
  await expect.poll(() => freeCards(page, todoId)).toEqual(['A-1', 'A-2', 'A-3']);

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
  await expect.poll(() => freeCards(page, todoId)).toEqual(['A-3']);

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

  // 8. T4b (D-87) : « Retirer » n'existe plus ; la colonne des cartes nouvelles (« À faire » : T6a la garde quand « Idées » devient première) ne s'archive pas, la raison est dite ;
  // une colonne non vide s'archive avec ses cartes (elles reviennent à sa restauration).
  await openPanel(page);
  await expect(rowOf(page, 'À faire').getByRole('button', { name: /^Retirer/ })).toHaveCount(0);
  await expect(rowOf(page, 'À faire').getByRole('button', { name: /^Archiver la colonne/ })).toBeDisabled();
  await expect(rowOf(page, 'À faire').getByRole('button', { name: /^Archiver la colonne/ })).toHaveAccessibleDescription('Cette colonne reçoit les cartes nouvelles : choisissez d’abord une autre colonne pour cela.');
  await rowOf(page, 'Fait').getByRole('button', { name: /^Archiver la colonne/ }).click();
  await shot(page, 'd1b-libre-archive-colonne-non-vide');
  await expect.poll(() => freeHeaders(page)).toEqual(['Idées', 'À faire', 'Je m’en occupe']);
  await closePanel(page);
  const todoNow = await idOf(page, projectId, 'À faire');
  expect(await freeCards(page, todoNow)).toEqual(['A-3']); // les deux cartes de « Fait » sont archivées avec leur colonne (elles reviennent à sa restauration)

  // 9. Historique du projet : « Carte placée… » lisible.
  await ongletProjet(page, 'Historique');
  await expect(page.getByText('A-1 placée dans « Je m’en occupe »').first()).toBeVisible();
  await shot(page, 'd1b-libre-historique');
  await app.close();
});

test('mode libre : projet clôturé, aucune commande de colonne, cartes non déplaçables', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Libre clos', 2, /Tableau libre d’essai/, publishFreeMethod);
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'À faire', rank: 'G' }, { label: 'Fait', rank: 'P' }] });
  await expect(page.locator('.kanban-col')).toHaveCount(2);
  expect(await boardMenuEntries(page)).toContain('Colonnes…');
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  await expect(page.getByTestId('kanban-columns-open')).toHaveCount(0);
  expect(await boardMenuEntries(page)).not.toContain('Colonnes…'); // projet clos : l'entrée est absente (le menu garde l'historique)
  await expect(page.getByTestId('kanban-add-column')).toHaveCount(0);
  await expect(page.locator('.kanban-add')).toHaveCount(0);
  await expect(page.locator('.kanban-card[draggable="true"]')).toHaveCount(0);
  await app.close();
});

/* ------------------------------------------------------------------------------------------ Étape 7 : regrouper */

test('regrouper et masquer n’existent plus : refusés, aucune commande ; chaque carte garde sa colonne et son étape en texte (K-LIBRE)', async () => {
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet regroupé', 3);
  const cardsOfProject = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const byRef = (ref: string) => cardsOfProject.find((c) => c.ref === ref)!;
  // Deux cartes d'étapes différentes, rangées chacune dans la colonne qui porte le nom de son étape.
  await api(page, 'items.transition', { id: byRef('A-1').id, rev: byRef('A-1').rev, to: 'terminee' });
  await api(page, 'items.transition', { id: byRef('A-2').id, rev: byRef('A-2').rev, to: 'annulee' });
  for (const [ref, name] of [['A-1', 'Terminée'], ['A-2', 'Annulée']] as const) await api(page, 'board.placeCard', { itemId: byRef(ref).id, viewKey: 'kanban', columnId: await idOf(page, projectId, name) });
  await expect.poll(() => cards(page, 'terminee')).toEqual(['A-1']);
  await expect.poll(() => cards(page, 'annulee')).toEqual(['A-2']);

  // 1. Les anciennes opérations sont refusées en français, rien n'est écrit.
  const GONE = 'Les colonnes de ce tableau sont à vous : masquer et regrouper n’existent plus';
  await expect(api(page, 'board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'annulee', mergedInto: 'terminee' })).rejects.toThrow(GONE);
  await expect(api(page, 'board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'bloquee', hidden: true })).rejects.toThrow(GONE);
  await expect(api(page, 'board.resetDisplay', { projectId, viewKey: 'kanban' })).rejects.toThrow(GONE);
  await expect(page.locator('.kanban-col')).toHaveCount(5);
  await expect(page.getByTestId('kanban-hidden-line')).toHaveCount(0);

  // 2. La fenêtre « Colonnes » n'a ni « Regrouper avec… », ni « Défaire le regroupement » ; chaque carte garde son étape en texte.
  await openPanel(page);
  await expect(panel(page).getByRole('button', { name: /Regrouper|regroupement/ })).toHaveCount(0);
  await closePanel(page);
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « Terminée »');
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-testid="kanban-card-step"]')).toHaveText('Statut « Annulée »');

  // 3. Déposer une carte dans la colonne d'une autre étape la range, sans changer son étape : le tableau ne passe aucune règle.
  const before = await api<{ ref: string; state: string; rev: number }[]>(page, 'items.list', { projectId });
  await dragCardToPosition(page, 'A-2', { name: 'Terminée', before: 'A-1' });
  await expect.poll(() => cards(page, 'terminee')).toEqual(['A-2', 'A-1']);
  const after = await api<{ ref: string; state: string; rev: number }[]>(page, 'items.list', { projectId });
  expect(after.find((i) => i.ref === 'A-2')).toMatchObject({ state: 'annulee', rev: before.find((i) => i.ref === 'A-2')!.rev });
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-testid="kanban-card-step"]')).toHaveText('Statut « Annulée »');
  await dragCardToColumn(page, 'A-3', { name: 'Terminée' });
  await expect.poll(() => cards(page, 'terminee')).toContain('A-3');
  expect((await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-3')!.state).toBe('a_faire');

  // 4. Relance : même disposition.
  ({ app, page } = await reopen(app, s, 'Projet regroupé'));
  await expect.poll(() => cards(page, 'terminee')).toHaveLength(3);
  await expect.poll(() => cards(page, 'annulee')).toEqual([]);
  await app.close();
});

/* --------------------------------------------------------------------------- Étape 8 : méthode fournie « Tableau libre » */

test('méthode fournie « Tableau libre » : un projet neuf montre un tableau libre vide et fonctionne de bout en bout, sans méthode d’essai', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Libre fourni');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Libre fourni'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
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
  await expect(page.getByText(/Tableau libre · v1\.2\.0/)).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === 'Projet tableau libre')!.id;

  // Tableau libre vide : le mode, l'invite, une colonne provisoire sans carte.
  await ongletProjet(page, 'Kanban');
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
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByText('Dernières modifications')).toBeVisible();
  await expect(page.getByText(/Avancement|En retard/)).toHaveCount(0);
  await shot(page, 'd1b-methode-tableau-libre-tableau-de-bord');
  await app.close();
});
