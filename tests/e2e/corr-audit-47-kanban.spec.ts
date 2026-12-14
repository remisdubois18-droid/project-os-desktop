/**
 * CORR-AUDIT-47 — corrections de l'audit croisé sur le tableau Kanban (UC-16) : type de la carte de l'ajout rapide selon le
 * tableau courant, bouton « Colonnes » d'un tableau libre vide, « Exception justifiée… » périmé, sortie du filtre par un déplacement,
 * focus au clavier (ajout rapide, filtre) et filtre par une étiquette retirée. Écran réel (Electron), souris et clavier.
 * Règle : jamais `check()` / `uncheck()` sur une case dont l'état vient de l'écriture au serveur : on clique, puis on attend l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isoToday, kanbanSansStatut, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToPosition, START_COLUMN } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';
import { boardMenuEntries } from './helpers/tl2-menus';
import { ongletProjet } from './helpers/onglets-projet';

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
async function setup(s: Sandbox, projectName: string, method: RegExp, prepare?: (page: Page) => Promise<void>) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Correctifs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Correctifs'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  if (prepare) await prepare(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  return { app, page, projectId };
}

/** La méthode prête à l'emploi « Hybride » (deux tableaux de types différents, mêmes étapes) est ajoutée à l'espace par l'écran. */
async function addHybrid(page: Page): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter à l’espace « Hybride : jalons et itérations » v1.0.0', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
}

const addButton = (page: Page, column: string) => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[column] ?? column}"] .kanban-add`);
const live = (page: Page) => page.getByTestId('kanban-live');
const shown = (page: Page) => page.locator('.kanban-card .ref').allTextContents();

test('ajout rapide : le type vient du tableau courant, un titre à moitié saisi ne suit pas', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet hybride', /Hybride : jalons et itérations/, addHybrid);

  // Premier tableau (tâches) : un titre à moitié saisi, puis on change de tableau.
  await page.getByRole('button', { name: 'Passer cette étape' }).click(); // éléments de départ proposés par la méthode : aucun
  await ongletProjet(page, 'Tableau des tâches', { exact: true });
  await expect(page.locator('.kanban[data-view="tableau_taches"]')).toBeVisible();
  const first = page.locator('.kanban-col').first().locator('.kanban-add');
  await first.click();
  await page.getByLabel('Titre de la carte').fill('Brouillon de tâche');
  await ongletProjet(page, 'Tableau des actions', { exact: true });
  await expect(page.locator('.kanban[data-view="tableau_actions"]')).toBeVisible();
  await expect(page.getByLabel('Titre de la carte')).toHaveCount(0);

  // Second tableau (actions) : la carte ajoutée est une action et s'affiche sur ce tableau.
  await page.locator('.kanban-col').first().locator('.kanban-add').click();
  await page.getByLabel('Titre de la carte').fill('Ma nouvelle action');
  await page.keyboard.press('Enter');
  await expect(page.locator('.kanban-card', { hasText: 'Ma nouvelle action' })).toHaveCount(1);
  const items = await api<{ title: string; typeKey: string }[]>(page, 'items.list', { projectId });
  expect(items.filter((i) => i.title === 'Ma nouvelle action').map((i) => i.typeKey)).toEqual(['action']);
  expect(items.some((i) => i.title === 'Brouillon de tâche')).toBe(false);
  await shot(page, 'corr-audit-47-ajout-second-tableau');

  // « Fiche complète… » : la fiche est celle d'une action, pas d'une tâche.
  await page.getByLabel('Titre de la carte').fill('Titre pour la fiche');
  await page.getByRole('button', { name: 'Fiche complète…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titre')).toHaveValue('Titre pour la fiche');
  await expect(dialog).toContainText(/Action/);
  await expect(dialog).not.toContainText(/Tâche/);
  await page.keyboard.press('Escape');
  await app.close();
});

test('ajout rapide : Échap, « Annuler » et « Fiche complète… » (puis sa fermeture) rendent le focus au bouton « + Ajouter une carte »', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet focus', /Méthode simple/);
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Carte 1' });
  await ongletProjet(page, 'Kanban', { exact: true });
  const add = addButton(page, 'a_faire');
  await add.click();
  await page.getByLabel('Titre de la carte').fill('abandon');
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Titre de la carte')).toHaveCount(0);
  await expect(add).toBeFocused();
  await add.click();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByLabel('Titre de la carte')).toHaveCount(0);
  await expect(add).toBeFocused();
  await add.click();
  await page.getByLabel('Titre de la carte').fill('Titre pour la fiche');
  await page.getByRole('button', { name: 'Fiche complète…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titre')).toHaveValue('Titre pour la fiche');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
  await app.close();
});

async function publishFreeMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre47', name: 'Tableau libre d’essai' });
  const def = structuredClone(draft.definition);
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

test('tableau libre sans colonne : « Colonnes » ne promet rien, et la fenêtre ne s’ouvre pas toute seule à la première colonne', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet libre vide', /Tableau libre d’essai/, publishFreeMethod);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.getByTestId('kanban-add-column')).toContainText('Ce tableau n’a pas encore de colonnes.');
  // TL2 : « Colonnes… » est une entrée du menu du tableau ; sans colonne, elle ne promet rien (absente).
  expect(await boardMenuEntries(page)).not.toContain('Colonnes…');
  await page.getByTestId('kanban-start-columns').click();
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await boardMenuEntries(page)).toContain('Colonnes…');
  await app.close();
});

async function publishRefusMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: { workflows: { key: string; transitions?: unknown[] }[] } }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.corr47_refus', name: 'Méthode d’essai refus' });
  const def = draft.definition;
  def.workflows.find((w) => w.key === 'action')!.transitions = [
    { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
    { from: ['en_cours', 'bloquee'], to: 'terminee', label: 'Terminer', conditions: [{ op: 'filled', field: 'responsable' }], derogable: true },
  ];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

test('plus de « Exception justifiée… » au tableau : déposer une carte vers une étape que la méthode refuse la range sans rien refuser ni écrire ; la fiche garde les règles (K-LIBRE, D-66)', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet refus', /Méthode d’essai refus/, publishRefusMethod);
  await kanbanSansStatut(page, projectId); // ces essais portent sur le rangement libre (K-LIBRE)
  const make = (title: string) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title });
  const put = async (id: string, to: string) => api(page, 'items.transition', { id, rev: (await api<{ rev: number }>(page, 'items.get', { id })).rev, to });
  const a1 = await make('Une');
  await put(a1.id, 'en_cours');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  const before = await api<{ state: string; rev: number }>(page, 'items.get', { id: a1.id });

  // 1. « Terminer » exige un responsable (condition dérogeable) : le tableau ne le demande pas, il range la carte.
  await dragCardToPosition(page, 'A-1', { name: 'Terminée', bottom: true });
  await expect(page.locator('.kanban-col[aria-label="Colonne Terminée"] .kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exception justifiée…' })).toHaveCount(0);
  await expect(page.locator('.kanban-derogate')).toHaveCount(0);
  expect(await api(page, 'items.get', { id: a1.id })).toMatchObject({ state: before.state, rev: before.rev });
  expect((await api<{ action: string }[]>(page, 'history.list', { entityId: a1.id })).filter((e) => e.action.includes('transition'))).toHaveLength(1); // le seul passage est celui fait par l'API avant

  // 2. Les règles de la méthode restent celles de la fiche : « Terminer » y est refusé sans responsable, et « Exception justifiée… » y est proposé.
  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Terminer', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Exception justifiée…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await app.close();
});

test('filtre « En retard » : déplacer une carte au clavier ne la fait pas sortir du filtre (son étape ne change pas) ; elle en sort quand son étape change par la fiche', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet retard', /Méthode simple/);
  await kanbanSansStatut(page, projectId); // ces essais portent sur le rangement libre (K-LIBRE)
  const old = '2020-01-01';
  for (const [n, due] of [[1, old], [2, isoToday()]] as const) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}`, fields: { echeance: due, responsable: 'Alex' } });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await dlg.getByTestId('kanban-filter-overdue').click();
  await expect(dlg.getByTestId('kanban-filter-overdue')).toBeChecked();
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
  await expect.poll(() => shown(page)).toEqual(['A-1']);

  // Au clavier : Alt + → jusqu'à « Terminée » ; la carte est rangée de colonne en colonne, son étape et son retard ne changent pas : elle reste dans le filtre.
  const open = page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open');
  await tabUntilFocused(page, open);
  for (const column of ['en_cours', 'bloquee', 'terminee']) {
    await page.keyboard.press('Alt+ArrowRight');
    await expect(page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[column] ?? column}"] .kanban-card[data-item-ref="A-1"]`)).toBeVisible();
    await expect(open).toBeFocused();
  }
  await expect.poll(() => shown(page)).toEqual(['A-1']);
  await expect(live(page)).toHaveText(/A-1 est maintenant en position 1 sur 1 dans « Terminée »\./);
  await expect(live(page)).not.toContainText('plus affichée');
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await shot(page, 'corr-audit-47-sortie-du-filtre');

  // L'étape change par la fiche : la carte n'est plus en retard (terminée), elle sort du filtre.
  const items = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const a1 = items.find((i) => i.ref === 'A-1')!;
  for (const to of ['en_cours', 'bloquee', 'terminee']) await api(page, 'items.transition', { id: a1.id, rev: (await api<{ rev: number }>(page, 'items.get', { id: a1.id })).rev, to });
  await expect.poll(() => shown(page)).toEqual([]);

  await app.close();
});

test('filtre : la pose d’une étiquette qui fait sortir la carte rend le focus à « Filtrer »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet étiquettes', /Méthode simple/);
  for (const n of [1, 2, 3]) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  const urgent = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-1')!.id, labelId: urgent });
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] .kanban-label')).toHaveCount(1);

  // 1. « Sans étiquette » ; on pose « Urgent » sur A-2 : la carte sort, et à la fermeture de la fenêtre le focus va à « Filtrer ».
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await dlg.getByTestId('kanban-filter-no-label').click();
  await expect(dlg.getByTestId('kanban-filter-no-label')).toBeChecked();
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => shown(page)).toEqual(['A-2', 'A-3']);
  await page.locator('.kanban-card[data-item-ref="A-2"]').getByTestId('kanban-labels-open').click();
  const labelsDlg = page.getByRole('dialog', { name: 'A-2 — Étiquettes' });
  const row = labelsDlg.locator('[data-label-row="Urgent"] input[type="checkbox"]');
  await row.click();
  await expect(row).toBeChecked();
  await expect.poll(() => shown(page)).toEqual(['A-3']);
  await labelsDlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(labelsDlg).toBeHidden();
  await expect(page.getByTestId('kanban-filter-open')).toBeFocused();
  await page.getByTestId('kanban-filter-clear').click();
  await expect(page.getByTestId('kanban-filter-banner')).toHaveCount(0);

  await app.close();
});

test('filtre : « Effacer » du bandeau rend le focus au bouton « Filtrer »', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet effacer', /Méthode simple/);
  for (const n of [1, 2, 3]) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await dlg.locator('#kanban-filter-text').fill('Carte 3');
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => shown(page)).toEqual(['A-3']);
  await page.getByTestId('kanban-filter-clear').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('kanban-filter-banner')).toHaveCount(0);
  await expect(page.getByTestId('kanban-filter-open')).toBeFocused();
  await app.close();
});

test('filtre : une étiquette retirée alors qu’elle est cochée sort du filtre, avec une phrase', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet étiquette retirée', /Méthode simple/);
  for (const n of [1, 2, 3]) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  const urgent = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-1')!.id, labelId: urgent });
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] .kanban-label')).toHaveCount(1);
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  // Filtre par « Urgent » (cochée dans la fenêtre), puis l'étiquette est retirée (comme depuis un autre poste).
  const box = dlg.locator(`[data-label-id="${urgent}"]`);
  await box.click();
  await expect(box).toBeChecked();
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => shown(page)).toEqual(['A-1']);
  await api(page, 'label.remove', { projectId, id: urgent });
  await expect(page.getByTestId('kanban-filter-banner')).toHaveCount(0);
  await expect.poll(() => shown(page)).toEqual(['A-1', 'A-2', 'A-3']);
  await expect(live(page)).toContainText('Le filtre par l’étiquette « Urgent » a été retiré : elle n’existe plus');
  await shot(page, 'corr-audit-47-etiquette-retiree');
  await app.close();
});
