/**
 * K-LIBRE, étape 3b (UC-16, UC-37, UC-42) — les colonnes du tableau sont libres sur tous les projets et le Kanban ne change jamais
 * l'étape d'une carte (D-66). Souris réelle (glisser HTML5 natif) et clavier ; chaque `launch` est suivi de `applyHostedDisplay`.
 * Le tableau de bord, le centre de rappels et le retard d'une carte sont relevés avant et après chaque geste du tableau : rien ne
 * change. L'étape se change dans la fiche (volet « Statut »), ce que ce fichier prouve aussi dans l'autre sens.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, kanbanSansStatut, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToColumn, dragCardToPosition } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';
import { boardMenuButton, boardMenuEntries, openColumnsPanel } from './helpers/tl2-menus';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';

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

/** Espace + projet de la méthode demandée ; `prepare` publie une méthode d'essai avant la création du projet. */
async function setup(s: Sandbox, projectName: string, method: RegExp = /Méthode simple/, prepare?: (page: Page) => Promise<void>) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Colonnes libres');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Colonnes libres'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  // Panneau de premier lancement (UI-08) : écarté pour garder la géométrie du glisser-déposer aux coordonnées.
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  if (prepare) await prepare(page);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  await kanbanSansStatut(page, projectId); // ces essais portent sur le rangement libre (K-LIBRE)
  return { app, page, projectId };
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await ongletProjet(next.page, 'Kanban', { exact: true });
  return next;
}

const headers = (page: Page) => page.locator('.kanban-col .kanban-col-header > span:first-child').allTextContents();
const cardsIn = (page: Page, name: string) => page.locator(`.kanban-col[aria-label="Colonne ${name}"] .kanban-card .ref`).allTextContents();
const step = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"] [data-testid="kanban-card-step"]`);
const panel = (page: Page) => page.getByRole('dialog', { name: 'Colonnes du tableau' });
const rowOf = (page: Page, label: string) => panel(page).locator('.kanban-columns-row', { has: page.locator('strong', { hasText: new RegExp(`^${label}$`) }) });
const openPanel = async (page: Page) => {
  await openColumnsPanel(page); // TL2 : la porte est l'entrée « Colonnes… » du menu du tableau
  await expect(panel(page)).toBeVisible();
};
const closePanel = async (page: Page) => {
  await panel(page).getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(panel(page)).toBeHidden();
};
const live = (page: Page) => page.getByTestId('kanban-live');

/** Relevé de tout ce que le tableau ne doit jamais faire bouger : encart « Avancement », « En retard », centre de rappels. */
async function readout(page: Page): Promise<{ avancement: string; retards: string; rappels: string }> {
  await ongletProjet(page, 'Tableau de bord');
  const avancement = (await page.locator('[data-cockpit="avancement"]').textContent()) ?? '';
  const retards = (await page.locator('[data-cockpit="retards"]').textContent()) ?? '';
  // Nom lu du bouton porté par son texte depuis D-336 (plus d'aria-label).
  // Le centre de rappels se charge après l'écran : on attend deux lectures identiques à 700 ms d'intervalle.
  let rappels = await page.getByTestId('reminders-button').evaluate((el) => `Rappels${el.querySelector('.sr-only')?.textContent ?? ''}`);
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(700); // attente voulue : intervalle entre deux lectures comparées
    const again = await page.getByTestId('reminders-button').evaluate((el) => `Rappels${el.querySelector('.sr-only')?.textContent ?? ''}`);
    if (again === rappels) break;
    rappels = again;
  }
  await ongletProjet(page, 'Kanban', { exact: true });
  return { avancement, retards, rappels };
}

test('projet à étapes : colonnes de départ, ajouter, renommer, déplacer, retirer ; glisser, clavier et ajout rapide ne changent ni l’étape, ni l’avancement, ni le tableau de bord, ni les rappels', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet colonnes libres');
  const make = (title: string, due: string) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { echeance: due, responsable: 'Alex' } });
  const a1 = await make('Relancer le fournisseur', addDays(isoToday(), -3)); // en retard
  const a2 = await make('Valider le budget', addDays(isoToday(), 10));
  const a3 = await make('Préparer la recette', addDays(isoToday(), 5));
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  // Colonnes de départ créées avec le projet : une par étape, aux noms de la méthode, étape de chaque carte en texte.
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  for (const ref of ['A-1', 'A-2', 'A-3']) await expect(step(page, ref)).toHaveText('Statut « À faire »');
  const t0 = await readout(page);
  expect(t0.retards).toContain('A-1');
  expect(t0.avancement).toContain('0 terminé sur 3');
  await shot(page, 'klibre-tableau-etapes-colonnes-de-depart');

  // 1. Ajouter « Revue » ; renommer « En cours » ; mettre « Revue » en première position ; retirer une colonne non vide avec destination.
  await page.getByTestId('kanban-add-column-open').click();
  await page.getByLabel('Nom de la nouvelle colonne').fill('Revue');
  await page.getByLabel('Nom de la nouvelle colonne').press('Enter');
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée', 'Revue']);
  await expect(page.getByLabel('Nom de la nouvelle colonne')).toBeFocused(); // le champ reste ouvert pour la suivante
  await page.getByRole('button', { name: 'Annuler' }).click();
  await dragCardToColumn(page, 'A-2', { name: 'Bloquée' }); // « Bloquée » devient une colonne non vide
  await expect(live(page)).toHaveText(/A-2 est maintenant en position 1 sur 1 dans «\sBloquée\s»\./);
  await openPanel(page);
  await rowOf(page, 'En cours').getByRole('button', { name: /^Renommer/ }).click();
  await panel(page).getByLabel('Nom de la colonne').fill('Je m’en occupe');
  await panel(page).getByRole('button', { name: 'Enregistrer' }).click();
  await expect(rowOf(page, 'Je m’en occupe')).toBeVisible();
  // Un clic à la fois, chacun constaté : un clic donné pendant l'enregistrement du précédent est ignoré (recette Windows
  // du 2026-12-16, plus lente : une montée perdue sur cinq).
  for (let i = 0; i < 5; i++) {
    await rowOf(page, 'Revue').getByRole('button', { name: /^Monter/ }).click();
    await expect.poll(async () => (await headers(page)).indexOf('Revue')).toBe(4 - i);
  }
  await expect.poll(() => headers(page)).toEqual(['Revue', 'À faire', 'Je m’en occupe', 'Bloquée', 'Terminée', 'Annulée']);
  // T4b (D-87) : « Retirer » n'existe plus. « Archiver la colonne » range « Bloquée » avec sa carte, sans rien perdre.
  await expect(panel(page).getByRole('button', { name: /^Retirer/ })).toHaveCount(0);
  await expect(panel(page).getByTestId('kanban-archive-help')).toContainText('Archiver cette colonne la range avec ses cartes ; vous pourrez la restaurer.');
  await rowOf(page, 'Bloquée').getByRole('button', { name: /^Archiver la colonne/ }).click();
  await shot(page, 'klibre-archive-colonne-non-vide');
  await expect.poll(() => headers(page)).toEqual(['Revue', 'À faire', 'Je m’en occupe', 'Terminée', 'Annulée']);
  await closePanel(page);
  await expect(boardMenuButton(page)).toBeFocused(); // la fenêtre rend le focus au bouton du menu du tableau, d'où elle s'ouvre
  // Relance complète : même disposition ; T6a (point 4) : « Revue » est devenue première, mais « À faire » (l'ancienne première) reste la colonne des cartes nouvelles : les cartes sans rangement n'ont pas bougé.
  ({ app, page } = await reopen(app, s, 'Projet colonnes libres'));
  await expect.poll(() => headers(page)).toEqual(['Revue', 'À faire', 'Je m’en occupe', 'Terminée', 'Annulée']);
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['A-1', 'A-3']);
  await expect.poll(() => cardsIn(page, 'Revue')).toEqual([]);
  expect(await readout(page)).toEqual(t0);

  // 2. Glisser A-1 vers « Je m’en occupe » à une position précise : l'étape et la révision de la carte, son historique, le tableau de
  //    bord et les rappels sont inchangés (A-1 est toujours en retard). La zone d'état annonce la position.
  const before = await api<{ state: string; rev: number }>(page, 'items.get', { id: a1.id });
  await dragCardToPosition(page, 'A-1', { name: 'Je m’en occupe', bottom: true }, async () => {
    await expect(page.locator('.kanban-card[data-drop]')).toHaveCount(0); // colonne vide : le trait n'existe qu'entre deux cartes
  });
  await expect.poll(() => cardsIn(page, 'Je m’en occupe')).toEqual(['A-1']);
  await expect(live(page)).toHaveText('A-1 est maintenant en position 1 sur 1 dans « Je m’en occupe ».');
  expect(await api(page, 'items.get', { id: a1.id })).toMatchObject({ state: before.state, rev: before.rev });
  expect((await api<{ action: string }[]>(page, 'history.list', { entityId: a1.id })).filter((e) => e.action === 'transitioned')).toHaveLength(0);
  await expect(step(page, 'A-1')).toHaveText('Statut « À faire »');
  expect(await readout(page)).toEqual(t0);

  // 3. Déposer A-1 dans une colonne nommée « Terminée » : sa fiche affiche toujours son étape d'avant, rien d'autre ne change.
  await dragCardToPosition(page, 'A-1', { name: 'Terminée', bottom: true });
  await expect.poll(() => cardsIn(page, 'Terminée')).toEqual(['A-1']);
  expect(await api(page, 'items.get', { id: a1.id })).toMatchObject({ state: before.state, rev: before.rev });
  expect(await readout(page)).toEqual(t0);
  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-state="a_faire"]')).toBeVisible();
  await expect(dialog.locator('[data-state="terminee"]')).toHaveCount(0);
  await shot(page, 'klibre-fiche-apres-glisser-etape-inchangee');

  // 4. Dans l'autre sens : changer l'étape dans le volet « Statut » ne déplace pas la carte, qui garde sa colonne et sa place.
  await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'En cours', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /»\s: En cours \(A-1\)/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect.poll(() => cardsIn(page, 'Terminée')).toEqual(['A-1']);
  await expect(step(page, 'A-1')).toHaveText('Statut « En cours »');
  // Le statut est lu en premier après le titre ; l'échéance, le retard et la priorité suivent (D-1316).
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open')).toHaveAttribute('aria-describedby', new RegExp(`^${(await step(page, 'A-1').getAttribute('id'))!}(?: |$)`));

  // 5. Alt + → : colonne voisine, étape inchangée, focus gardé, annonce lue.
  const open = page.locator('.kanban-card[data-item-ref="A-3"] .kanban-card-open');
  await tabUntilFocused(page, open);
  const a3Before = await api<{ state: string; rev: number }>(page, 'items.get', { id: a3.id });
  await page.keyboard.press('Alt+ArrowRight');
  // T6a (point 4) : A-3 était restée dans « À faire » (ancienne première) ; la colonne voisine est « Je m’en occupe » ; A-2 est archivée avec « Bloquée » (T4b, D-87).
  await expect.poll(() => cardsIn(page, 'Je m’en occupe')).toEqual(['A-3']);
  await expect(open).toBeFocused();
  await expect(live(page)).toHaveText('A-3 est maintenant en position 1 sur 1 dans « Je m’en occupe ».');
  expect(await api(page, 'items.get', { id: a3.id })).toMatchObject({ state: a3Before.state, rev: a3Before.rev });
  await expect(step(page, 'A-3')).toHaveText('Statut « À faire »');
  void a2;

  // 6. Ajout rapide au bas de « Revue » et de « Je m’en occupe » : cartes créées à l'étape de départ de leur type, rangées dans la colonne.
  for (const column of ['Revue', 'Je m’en occupe']) {
    await page.locator(`.kanban-col[aria-label="Colonne ${column}"] .kanban-add`).click();
    await page.getByLabel('Titre de la carte').fill(`Rapide ${column}`);
    await page.getByLabel('Titre de la carte').press('Enter');
    await expect(page.locator(`.kanban-col[aria-label="Colonne ${column}"] .kanban-card`, { hasText: `Rapide ${column}` })).toHaveCount(1);
    await page.getByLabel('Titre de la carte').press('Escape');
  }
  const created = (await api<{ title: string; state: string; ref: string }[]>(page, 'items.list', { projectId })).filter((i) => i.title.startsWith('Rapide '));
  expect(created).toHaveLength(2);
  for (const c of created) expect(c.state).toBe('a_faire');
  await expect(step(page, created.find((c) => c.title === 'Rapide Je m’en occupe')!.ref)).toHaveText('Statut « À faire »');
  // Rien dans la liste des projets ni le portefeuille n'a lu une colonne : le retard de A-1 est toujours compté (étape « En cours », échéance passée).
  expect((await readout(page)).retards).toContain('A-1');
  await app.close();
});

test('clavier seul : les commandes de colonne ont une voie sans glisser, avec le focus attendu à chaque geste', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet clavier colonnes');
  for (const t of ['Une', 'Deux']) await api(page, 'items.create', { projectId, typeKey: 'action', title: t });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);

  // La fenêtre « Colonnes » : ouverture au clavier par le menu du tableau (Entrée, puis l'entrée « Colonnes… ») ; Échap la ferme
  // et rend le focus au bouton du menu du tableau.
  const openButton = boardMenuButton(page);
  await tabUntilFocused(page, openButton);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Colonnes…', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(openButton).toBeFocused();

  // Monter / descendre : le focus reste sur la commande utilisée ; en bout de liste elle ne fait plus rien, mais garde le focus.
  await page.keyboard.press('Enter'); // ouvre le menu du tableau
  await page.keyboard.press('Enter'); // « Colonnes… » (première entrée) ouvre la fenêtre
  await expect(panel(page)).toBeVisible();
  const up = rowOf(page, 'En cours').getByRole('button', { name: /^Monter/ });
  const down = rowOf(page, 'En cours').getByRole('button', { name: /^Descendre/ });
  await up.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => headers(page)).toEqual(['En cours', 'À faire', 'Bloquée', 'Terminée', 'Annulée']);
  await expect(up).toBeDisabled();
  await expect(up).toBeFocused();
  await down.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  await expect(down).toBeFocused();

  // Un renommage refusé : message lié au champ, focus gardé dans le champ, rien d'écrit.
  const rename = rowOf(page, 'Bloquée').getByRole('button', { name: /^Renommer/ });
  await rename.focus();
  await page.keyboard.press('Enter');
  const field = panel(page).getByLabel('Nom de la colonne');
  await expect(field).toBeFocused();
  await field.fill('   ');
  await page.keyboard.press('Enter');
  await expect(panel(page).getByTestId('kanban-rename-error')).toHaveText('Le nom de la colonne est obligatoire.');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAttribute('aria-describedby', /kanban-rename-error-/);
  await field.fill('Tabu\tlation'); // un champ de saisie retire les sauts de ligne tout seul ; la tabulation, caractère de contrôle, arrive jusqu'à la règle
  await page.keyboard.press('Enter');
  await expect(panel(page).getByTestId('kanban-rename-error')).toContainText('ne peut pas contenir de saut de ligne ni de caractère de contrôle');
  await expect(field).toBeFocused();
  await field.fill('À examiner');
  await page.keyboard.press('Enter');
  await expect(rowOf(page, 'À examiner')).toBeVisible();
  await expect(rowOf(page, 'À examiner').getByRole('button', { name: /^Renommer/ })).toBeFocused();

  // T4b (D-87) : « Archiver la colonne » au clavier (Entrée) ; la ligne disparaît, le focus va à la colonne voisine.
  const archiveBtn = rowOf(page, 'Annulée').getByRole('button', { name: /^Archiver la colonne/ });
  await archiveBtn.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'À examiner', 'Terminée']);
  await expect(rowOf(page, 'Terminée').getByRole('button', { name: /^Renommer/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(openButton).toBeFocused();
  await app.close();
});

test('« Commencer avec les statuts de la méthode » : un tableau à étapes sans colonne reçoit une colonne par étape, le focus va à la première, les cartes gardent leur étape', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet sans colonne');
  // Une vue Kanban ajoutée à la méthode après la création du projet : le projet y passe, et le tableau s'ouvre avec ses colonnes (studio-1).
  const project = (await api<{ project: { rev: number; methodKey: string; methodVersion: string } }>(page, 'projects.get', { id: projectId })).project;
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: project.methodKey, version: project.methodVersion }, key: 'essai.deux_tableaux', name: 'Deux tableaux d’essai' });
  const def = structuredClone(draft.definition);
  def.views.push({ key: 'kanban2', label: 'Second tableau', kind: 'kanban', typeKeys: ['action'] } as never);
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  const published = await api<{ version: string }>(page, 'methods.publish', { key: draft.key, version: draft.version });
  await api(page, 'projects.migrate', { id: projectId, rev: project.rev, toVersion: published.version, toKey: draft.key, acceptDataLoss: true });
  for (const t of ['Une', 'Deux']) await api(page, 'items.create', { projectId, typeKey: 'action', title: t });
  // Un tableau ajouté au projet sans ses colonnes, lui, s'ouvre vide.
  await api(page, 'board.addBoard', { projectId, name: 'Tableau vide', typeKeys: ['action'], labelId: null, statusColumns: false });
  await ouvrirProjet(page, 'Projet sans colonne');
  await ongletProjet(page, 'Second tableau', { exact: true });
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['A-1', 'A-2']);
  await ongletProjet(page, 'Tableau vide', { exact: true });
  await expect(page.getByTestId('kanban-add-column')).toContainText('Ce tableau n’a pas encore de colonnes.');
  await expect(page.locator('.kanban-col')).toHaveCount(1);
  await expect(page.locator('.kanban-col[data-column-id=""] .kanban-card')).toHaveCount(2);
  await expect(page.getByTestId('kanban-start-steps')).toHaveText('Commencer avec les statuts de la méthode');
  await expect(page.getByTestId('kanban-start-columns')).toHaveText('Commencer avec À faire, En cours, Fait');
  await shot(page, 'klibre-commencer-avec-les-etapes');
  await page.getByTestId('kanban-start-steps').dblclick();
  await expect.poll(() => headers(page)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']); // un seul appel : cinq colonnes, pas dix
  await expect(page.locator('.kanban-col').first().locator('.kanban-add')).toBeFocused();
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['A-1', 'A-2']);
  for (const ref of ['A-1', 'A-2']) await expect(step(page, ref)).toHaveText('Statut « À faire »');
  const history = await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 200 });
  expect(history.filter((e) => e.action === 'board.columnsAdded')).toHaveLength(1);
  // Ces colonnes suivent les statuts : la ligne du choix du chef de projet est là.
  await expect(page.getByTestId('kanban-status-line')).toBeVisible();
  await app.close();
});

test('deux tableaux d’un même projet : un menu, un titre à moitié saisi ou une fenêtre ne passent pas de l’un à l’autre, et l’ajout rapide crée une carte du type et dans la colonne du tableau affiché', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet hybride', /Hybride : jalons et itérations/, async (pg) => {
    const nav = pg.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Méthodes');
    await pg.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
    await pg.getByRole('dialog').getByRole('button', { name: 'Ajouter à l’Espace de travail « Hybride : jalons et itérations » v1.0.0', exact: true }).click();
    await expect(pg.getByRole('dialog')).toBeHidden();
    await rubrique(nav, 'Projets');
  });
  await page.getByRole('button', { name: 'Passer cette étape' }).click(); // éléments de départ proposés par la méthode : aucun
  await ongletProjet(page, 'Tableau des tâches', { exact: true });
  await expect(page.locator('.kanban[data-view="tableau_taches"]')).toBeVisible();
  const tasksColumns = await headers(page);
  expect(tasksColumns.length).toBeGreaterThan(1);
  // Un titre à moitié saisi sur le premier tableau ne passe pas au second (une fenêtre ouverte masque les onglets : elle ne peut pas suivre).
  await page.locator('.kanban-col').first().locator('.kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Brouillon de tâche');
  await ongletProjet(page, 'Tableau des actions', { exact: true });
  await expect(page.locator('.kanban[data-view="tableau_actions"]')).toBeVisible();
  await expect(page.getByLabel('Titre de la carte')).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);
  // Sur le second tableau : l'ajout rapide dans la deuxième colonne crée une action, rangée dans cette colonne.
  const columns = await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'tableau_actions' });
  const second = columns.columns[1]!;
  await page.locator(`.kanban-col[data-column-id="${second.id}"] .kanban-add`).click();
  await page.getByLabel('Titre de la carte').fill('Ma nouvelle action');
  await page.keyboard.press('Enter');
  await expect(page.locator(`.kanban-col[data-column-id="${second.id}"] .kanban-card`, { hasText: 'Ma nouvelle action' })).toHaveCount(1);
  const items = await api<{ title: string; typeKey: string; id: string }[]>(page, 'items.list', { projectId });
  const made = items.find((i) => i.title === 'Ma nouvelle action')!;
  expect(made.typeKey).toBe('action');
  expect(items.some((i) => i.title === 'Brouillon de tâche')).toBe(false);
  const board = await api<{ placements: { itemId: string; columnId: string }[] }>(page, 'board.get', { projectId, viewKey: 'tableau_actions' });
  expect(board.placements.find((p) => p.itemId === made.id)?.columnId).toBe(second.id);
  await app.close();
});

test('projet clôturé : la ligne du tableau reste, aucune commande de colonne, aucune carte déplaçable ni ajout', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet clos libre');
  for (const t of ['Une', 'Deux']) await api(page, 'items.create', { projectId, typeKey: 'action', title: t });
  await ongletProjet(page, 'Kanban', { exact: true });
  expect(await boardMenuEntries(page)).toContain('Colonnes…');
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  await expect(page.getByTestId('kanban-columns-open')).toHaveCount(0);
  expect(await boardMenuEntries(page)).not.toContain('Colonnes…'); // projet clos : l'entrée est absente
  await expect(page.getByTestId('kanban-add-column')).toHaveCount(0);
  await expect(page.locator('.kanban-add')).toHaveCount(0);
  await expect(page.locator('.kanban-mode-line')).toHaveText('Vos colonnes : à votre idée.');
  await expect(page.locator('.kanban-card[draggable="true"]')).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
  await app.close();
});
