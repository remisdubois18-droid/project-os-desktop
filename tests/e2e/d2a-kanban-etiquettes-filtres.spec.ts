/**
 * D2a — étiquettes, filtres et limite de cartes du tableau Kanban, à la souris réelle (glisser HTML5 natif) et au clavier
 * (UC-16 en non-régression, UC-37, UC-42). Étape 4 : les étiquettes (créer, poser, voir avec le nom écrit, renommer, recolorer,
 * retirer) ; étape 5 : les filtres ; étapes 6 et 7 : la limite de cartes (voir les tests suivants du même fichier).
 * Chaque lancement appelle `applyHostedDisplay` : `POS_E2E_WINDOW=1024x700` joue le parcours dans une fenêtre courte.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { creerCompte, ensureTestVault, isoToday, launch, passerEnEquipe, prendreCompte, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToColumn, dragCardToPosition, START_COLUMN } from './helpers/kanban';
import { columnMenuButton, openLimitDialog } from './helpers/tl2-menus';
import { existsSync, readFileSync } from 'node:fs';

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
async function setup(s: Sandbox, projectName: string, count: number, method: RegExp = /Méthode simple/, typeKey = 'action', prepare?: (page: Page) => Promise<void>, itemFields: Record<string, string> = {}) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Étiquettes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Etiquettes'));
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
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}`, fields: itemFields });
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await next.page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  return next;
}

/**
 * Range une carte dans la colonne qui porte ce nom, par l'API (comme un geste fait hors du tableau, ou par un autre poste).
 * K-LIBRE : une écriture d'étape (`items.transition`) ne déplace plus la carte dans le tableau ; seul le rangement la déplace.
 */
async function placeApi(page: Page, projectId: string, itemId: string, columnName: string): Promise<void> {
  const board = await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  await api(page, 'board.placeCard', { itemId, viewKey: 'kanban', columnId: board.columns.find((c) => c.label === columnName)!.id });
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const chips = (page: Page, ref: string) => card(page, ref).locator('.kanban-label');
const chipTexts = (page: Page, ref: string) => chips(page, ref).allTextContents();
const labelsDialog = (page: Page, ref: string) => page.getByRole('dialog', { name: `${ref} — Étiquettes` });
const openLabels = async (page: Page, ref: string) => {
  await card(page, ref).getByTestId('kanban-labels-open').click();
  await expect(labelsDialog(page, ref)).toBeVisible();
  return labelsDialog(page, ref);
};
const closeDialog = async (page: Page, ref: string) => {
  await labelsDialog(page, ref).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(labelsDialog(page, ref)).toBeHidden();
};
/** Crée une étiquette depuis la fenêtre ouverte, la pose sur la carte de la fenêtre. */
const createLabel = async (dlg: ReturnType<typeof labelsDialog>, ref: string, name: string, color: string) => {
  await dlg.locator('#kanban-label-new-name').fill(name);
  await dlg.locator('.kanban-labels-new').getByRole('radio', { name: color, exact: true }).check();
  await dlg.getByRole('button', { name: `Créer et poser sur ${ref}` }).click();
};

test('étiquettes : créer depuis une carte, poser plusieurs, voir le nom écrit, relancer, renommer, recolorer, retirer, doublon, onzième', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet étiquettes', 5);
  await expect(page.getByTestId('kanban-labels')).toHaveCount(0);

  // 1. Créer « Urgent » (Rouge) depuis A-1 : la pose se voit avec son nom écrit.
  let dlg = await openLabels(page, 'A-1');
  await expect(dlg.getByTestId('labels-none')).toBeVisible();
  await expect(dlg.locator('.kanban-labels-new').getByRole('radio')).toHaveCount(8);
  await createLabel(dlg, 'A-1', 'Urgent', 'Rouge');
  await expect(chips(page, 'A-1')).toHaveText(['Urgent']);
  await expect(chips(page, 'A-1').first()).toHaveAttribute('data-label-color', 'rouge');
  await expect(card(page, 'A-1').getByTestId('kanban-labels')).toHaveAttribute('aria-label', 'Étiquettes : Urgent');
  await shot(page, 'd2a-etiquette-creee-et-posee');
  // 2. Une deuxième, posée aussi sur A-1 : deux pastilles sur la même carte.
  await createLabel(dlg, 'A-1', 'Client', 'Bleu');
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Client', 'Urgent']);
  await expect(card(page, 'A-1').getByTestId('kanban-labels')).toHaveAttribute('aria-label', 'Étiquettes : Client, Urgent');
  await shot(page, 'd2a-fenetre-etiquettes');
  await closeDialog(page, 'A-1');
  // 3. La première posée sur une autre carte (case à cocher).
  dlg = await openLabels(page, 'A-2');
  await setLabelRow(dlg.locator('[data-label-row="Urgent"] input[type="checkbox"]'));
  await closeDialog(page, 'A-2');
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['Urgent']);
  await expect(card(page, 'A-3').getByTestId('kanban-labels')).toHaveCount(0);
  // Poser une étiquette ne change pas la carte (révision identique).
  const items = await api<{ ref: string; rev: number }[]>(page, 'items.list', { projectId });
  expect(items.map((i) => i.rev)).toEqual(items.map(() => 1));

  // 4. Relance complète : mêmes étiquettes, mêmes poses.
  ({ app, page } = await reopen(app, s, 'Projet étiquettes'));
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Client', 'Urgent']);
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['Urgent']);
  await expect(card(page, 'A-3').getByTestId('kanban-labels')).toHaveCount(0);

  // 5. Doublon refusé en français (casse et accents ignorés), rien n'est créé.
  dlg = await openLabels(page, 'A-3');
  await dlg.locator('#kanban-label-new-name').fill('client');
  await dlg.getByRole('button', { name: 'Créer et poser sur A-3' }).click();
  await expect(dlg.getByTestId('labels-error')).toHaveText('Une étiquette « Client » existe déjà : posez-la plutôt.');
  await expect(card(page, 'A-3').getByTestId('kanban-labels')).toHaveCount(0);
  await closeDialog(page, 'A-3');

  // 6. Renommer et recolorer « Urgent » (posée sur A-1 et A-2).
  dlg = await openLabels(page, 'A-1');
  await dlg.locator('[data-label-row="Urgent"]').getByTestId('label-edit').click();
  await dlg.locator('#kanban-label-edit-name').fill('À traiter');
  await dlg.locator('.kanban-labels-edit').getByRole('radio', { name: 'Vert', exact: true }).check();
  await dlg.locator('.kanban-labels-edit').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dlg.locator('[data-label-row="À traiter"]')).toBeVisible();
  await closeDialog(page, 'A-1');
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['À traiter']);
  await expect(chips(page, 'A-2').first()).toHaveAttribute('data-label-color', 'vert');

  // 7. Retirer une étiquette posée sur plusieurs cartes : la fenêtre dit sur combien.
  dlg = await openLabels(page, 'A-1');
  await dlg.locator('[data-label-row="À traiter"]').getByTestId('label-remove').click();
  await expect(dlg.getByTestId('label-remove-confirm')).toContainText('Elle est posée sur 2 cartes');
  await shot(page, 'd2a-retrait-etiquette-confirmation');
  await dlg.getByRole('button', { name: 'Retirer l’étiquette', exact: true }).click();
  await expect(dlg.locator('[data-label-row="À traiter"]')).toHaveCount(0);
  await closeDialog(page, 'A-1');
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Client']);
  await expect(card(page, 'A-2').getByTestId('kanban-labels')).toHaveCount(0);
  // Les cartes ne sont pas modifiées par le retrait.
  const after = await api<{ rev: number }[]>(page, 'items.list', { projectId });
  expect(after.map((i) => i.rev)).toEqual(after.map(() => 1));

  // 8. Onzième étiquette sur une carte : refusée en français.
  const ids: string[] = [];
  for (let n = 1; n <= 10; n++) {
    const st = await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: `Étiquette ${n}`, color: 'gris' });
    ids.push(st.labels.find((l) => l.name === `Étiquette ${n}`)!.id);
  }
  const a3 = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'A-3')!;
  for (const id of ids) await api(page, 'label.attach', { itemId: a3.id, labelId: id });
  await expect.poll(async () => (await chipTexts(page, 'A-3')).length).toBe(10);
  dlg = await openLabels(page, 'A-3');
  await dlg.locator('[data-label-row="Client"] input[type="checkbox"]').click();
  await expect(dlg.getByTestId('labels-error')).toHaveText('Une carte porte au plus 10 étiquettes : enlevez-en une avant d’en poser une autre.');
  await expect(dlg.locator('[data-label-row="Client"] input[type="checkbox"]')).not.toBeChecked();
  await closeDialog(page, 'A-3');
  await app.close();
});

test('étiquettes au clavier seul : Tab, Entrée, Espace, flèches des couleurs, Échap, focus rendu ; Alt + flèches intactes', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet clavier', 3);
  const st = await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  const urgent = st.labels[0]!.id;
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-2')!.id, labelId: urgent });
  await expect.poll(() => chipTexts(page, 'A-2')).toEqual(['Urgent']);

  // Tab jusqu'au bouton de la carte, Entrée ouvre la fenêtre, Espace coche, Échap ferme, le focus revient au bouton.
  const button = card(page, 'A-1').getByTestId('kanban-labels-open');
  await card(page, 'A-1').locator('.kanban-card-open').focus();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  const dlg = labelsDialog(page, 'A-1');
  await expect(dlg).toBeVisible();
  const check = dlg.locator('[data-label-row="Urgent"] input[type="checkbox"]');
  await expect(check).toBeFocused();
  await page.keyboard.press('Space');
  await expect(check).toBeChecked();
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Urgent']);
  // Les flèches choisissent la couleur dans le groupe de boutons radio.
  await dlg.locator('.kanban-labels-new').getByRole('radio', { name: 'Bleu', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(dlg.locator('.kanban-labels-new').getByRole('radio', { name: 'Vert', exact: true })).toBeChecked();
  // Alt + flèche dans le champ de la fenêtre ne déplace aucune carte et n'annonce rien.
  const live = page.getByTestId('kanban-live');
  const announced = (await live.textContent()) ?? '';
  await dlg.locator('#kanban-label-new-name').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.keyboard.press('Alt+ArrowRight');
  await expect(live).toHaveText(announced);
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(button).toBeFocused();

  // Alt + flèches fonctionnent toujours sur une carte étiquetée (A-2 → colonne voisine, focus gardé).
  await card(page, 'A-2').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-2"]')).toBeVisible();
  await expect(card(page, 'A-2').locator('.kanban-card-open')).toBeFocused();
  await expect(chips(page, 'A-2')).toHaveText(['Urgent']);
  await app.close();
});

test('étiquettes : glisser une carte étiquetée, ajout rapide inchangé, projet clôturé, tableau libre, Journal de l’espace', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet glisser', 3);
  const st = await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' });
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-1')!.id, labelId: st.labels[0]!.id });
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Urgent']);

  // Glisser : les étiquettes suivent la carte.
  await dragCardToColumn(page, 'A-1', { name: 'En cours' });
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-1"] .kanban-label')).toHaveText(['Urgent']);

  // Ajout rapide inchangé : titre + Entrée, la carte arrive sans étiquette.
  await page.locator('.kanban-col[aria-label="Colonne À faire"]').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Carte rapide');
  await page.keyboard.press('Enter');
  await expect(page.locator('.kanban-card')).toHaveCount(4);
  await expect(card(page, 'A-4').getByTestId('kanban-labels')).toHaveCount(0);

  // Journal de l'espace : le genre s'écrit « Étiquette », jamais le mot brut ; le filtre « Type d'élément » aussi.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Journal', exact: true })).toBeVisible();
  const kinds = page.getByLabel('Type d’élément');
  await expect(kinds.locator('option', { hasText: 'Étiquette' })).toHaveCount(1);
  await expect(kinds.locator('option', { hasText: /^label$/ })).toHaveCount(0);
  const row = page.locator('tr[data-seq]', { hasText: 'Étiquette créée' }).first();
  await expect(row).toContainText('Étiquette ·');
  await expect(row).not.toContainText(/\blabel\b/i);
  await shot(page, 'd2a-journal-etiquette');

  // Projet clôturé : aucune commande d'étiquette, pastilles visibles.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Projet glisser' }).first().click();
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.getByTestId('kanban-labels-open').first()).toBeVisible();
  const p = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project;
  await api(page, 'projects.close', { id: projectId, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
  await expect(page.getByTestId('kanban-labels-open')).toHaveCount(0);
  await expect(chips(page, 'A-1')).toHaveText(['Urgent']);
  await app.close();

  // Tableau libre (méthode fournie « Tableau libre ») : mêmes étiquettes.
  const s2 = sandbox();
  const free = await setup(s2, 'Projet libre', 2, /Tableau libre/, 'carte');
  app = free.app;
  page = free.page;
  const first = page.locator('.kanban-card').first();
  const ref = (await first.getAttribute('data-item-ref'))!;
  await first.getByTestId('kanban-labels-open').click();
  const dlg = labelsDialog(page, ref);
  await createLabel(dlg, ref, 'Idée', 'Violet');
  await expect(chips(page, ref)).toHaveText(['Idée']);
  await expect(chips(page, ref).first()).toHaveAttribute('data-label-color', 'violet');
  await app.close();
});

/* ----------------------------------------------------------------------------------------------- Filtres (étape 5) */

const shownRefs = (page: Page, state = 'a_faire') => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[state] ?? state}"] .kanban-card .ref`).allTextContents();
const allShown = (page: Page) => page.locator('.kanban-card .ref').allTextContents();
/**
 * Coche une case de la fenêtre des étiquettes : son état vient de l'écran après l'appel au serveur (case désactivée
 * pendant l'écriture), donc `check()` de Playwright, qui lit l'état aussitôt après le clic, est instable ; on clique
 * puis on attend l'état coché.
 */
const setLabelRow = async (box: Locator): Promise<void> => {
  await box.click();
  await expect(box).toBeChecked();
};
const filterOpen = async (page: Page) => {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les cartes' });
  await expect(dlg).toBeVisible();
  return dlg;
};
const filterClose = async (page: Page) => {
  await page.getByRole('dialog', { name: 'Filtrer les cartes' }).locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('dialog', { name: 'Filtrer les cartes' })).toBeHidden();
};
const banner = (page: Page) => page.getByTestId('kanban-filter-banner');
const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};
const eventsOf = async (page: Page, projectId: string, action?: string) => (await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 500 })).filter((e) => !action || e.action === action).length;

test('filtres : étiquette, personne, texte, échéance, combinaison, effacer ; local à l’écran, aucune écriture ; export de la vue non filtré', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet filtres', 0);
  const today = isoToday();
  const make = (title: string, fields: Record<string, string>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const a1 = await make('Préparer la réunion', { responsable: 'Marie', echeance: addDays(today, -10) });
  const a2 = await make('Écrire le rapport', { responsable: 'Paul', echeance: today });
  const a3 = await make('Relire', { responsable: 'Marie', echeance: addDays(today, 14) });
  await make('Archiver', {});
  await make('Clôturer le budget', { responsable: 'Marie', echeance: today });
  const lab = async (name: string, color: string) => (await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name, color })).labels.find((l) => l.name === name)!.id;
  const urgent = await lab('Urgent', 'rouge');
  const client = await lab('Client', 'bleu');
  for (const [item, id] of [[a1, urgent], [a2, client], [a3, urgent], [a3, client]] as const) await api(page, 'label.attach', { itemId: item.id, labelId: id });
  await expect(page.locator('.kanban-card')).toHaveCount(5);
  await expect.poll(() => chipTexts(page, 'A-3')).toEqual(['Client', 'Urgent']);
  const eventsBefore = await eventsOf(page, projectId);
  await expect(banner(page)).toHaveCount(0);

  // 1. Par étiquette : bandeau et compte exacts, colonnes vides gardées, en-tête « 2 sur 5 ».
  let dlg = await filterOpen(page);
  await expect(dlg).toContainText('Le filtre ne change aucune donnée : il cache seulement des cartes sur cet écran.');
  await dlg.locator('[data-label-id]').first().check(); // « Client » (ordre d'affichage)
  await dlg.getByTestId('kanban-filter-labels').locator('label', { hasText: 'Urgent' }).getByRole('checkbox').check();
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-2', 'A-3']);
  await expect(banner(page)).toContainText('2 cartes masquées par le filtre');
  await expect(page.locator('.kanban-col')).toHaveCount(5);
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-col-header .count')).toHaveText('3 sur 5');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-col-header .count')).toHaveText('0');
  await shot(page, 'd2a-filtre-bandeau-actif');
  // Un seul critère à la fois : « Urgent » seule.
  dlg = await filterOpen(page);
  await dlg.locator('[data-label-id]').first().uncheck();
  await shot(page, 'd2a-filtre-fenetre');
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-3']);
  await expect(banner(page)).toContainText('3 cartes masquées par le filtre');

  // 2. Combinaison : étiquette Urgent ET personne Marie (ET entre critères) ; puis OU dans un critère (Marie ou Paul).
  dlg = await filterOpen(page);
  await dlg.getByTestId('kanban-filter-people').locator('label', { hasText: 'Marie' }).getByRole('checkbox').check();
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-3']);
  dlg = await filterOpen(page);
  await dlg.getByTestId('kanban-filter-people').locator('label', { hasText: 'Marie' }).getByRole('checkbox').uncheck();
  await dlg.getByTestId('kanban-filter-people').locator('label', { hasText: 'Paul' }).getByRole('checkbox').check();
  await filterClose(page);
  // Urgent ET Paul : aucune carte (A-2 est de Paul mais « Client » seulement).
  await expect.poll(() => allShown(page)).toEqual([]);
  await expect(banner(page)).toContainText('5 cartes masquées par le filtre');
  dlg = await filterOpen(page);
  await dlg.getByTestId('kanban-filter-labels').locator('label', { hasText: 'Urgent' }).getByRole('checkbox').uncheck();
  await dlg.getByTestId('kanban-filter-people').locator('label', { hasText: 'Marie' }).getByRole('checkbox').check();
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-2', 'A-3', 'A-5']);
  // Personne : « Sans responsable » seul.
  dlg = await filterOpen(page);
  for (const name of ['Marie', 'Paul']) await dlg.getByTestId('kanban-filter-people').locator('label', { hasText: name }).getByRole('checkbox').uncheck();
  await dlg.getByTestId('kanban-filter-no-person').check();
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-4']);
  // Étiquette : « Sans étiquette ».
  dlg = await filterOpen(page);
  await dlg.getByTestId('kanban-filter-no-person').uncheck();
  await dlg.getByTestId('kanban-filter-no-label').check();
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-4', 'A-5']);
  await page.getByTestId('kanban-filter-clear').click();
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5']);

  // 3. Texte : titre ou référence, sans casse ni accents.
  dlg = await filterOpen(page);
  await dlg.locator('#kanban-filter-text').fill('reunion');
  await expect.poll(() => allShown(page)).toEqual(['A-1']);
  await dlg.locator('#kanban-filter-text').fill('ÉCRIRE');
  await expect.poll(() => allShown(page)).toEqual(['A-2']);
  await dlg.locator('#kanban-filter-text').fill('a-4');
  await expect.poll(() => allShown(page)).toEqual(['A-4']);
  await dlg.locator('#kanban-filter-text').fill('introuvable');
  await expect.poll(() => allShown(page)).toEqual([]);
  await expect(banner(page)).toContainText('5 cartes masquées par le filtre');
  await dlg.getByTestId('kanban-filter-clear-all').click();
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => allShown(page)).toHaveLength(5);

  // 4. Échéance : « En retard » = les cartes marquées « En retard » ; « Cette semaine » (lundi au dimanche, quelle que soit l'étape).
  await dlg.getByTestId('kanban-filter-overdue').check();
  await expect.poll(() => allShown(page)).toEqual(['A-1']);
  await expect(card(page, 'A-1').locator('.overdue-tag')).toBeVisible();
  await dlg.getByTestId('kanban-filter-overdue').uncheck();
  await dlg.getByTestId('kanban-filter-week').check();
  await expect.poll(() => allShown(page)).toEqual(['A-2', 'A-5']);
  await expect(dlg).toContainText('Du lundi au dimanche de la semaine en cours.');
  await dlg.getByTestId('kanban-filter-overdue').check();
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-2', 'A-5']);
  await dlg.getByTestId('kanban-filter-clear-all').click();
  await filterClose(page);

  // 5. Local : aucune écriture, aucun événement ; il survit à l'ouverture d'une fiche et au passage à une autre vue (TL3, D-84), et se perd à la relance.
  dlg = await filterOpen(page);
  await dlg.locator('#kanban-filter-text').fill('rapport');
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-2']);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  await card(page, 'A-2').locator('.kanban-card-open').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => allShown(page)).toEqual(['A-2']);
  await expect(banner(page)).toContainText('4 cartes masquées par le filtre');
  // Export de la vue avec un filtre actif : le fichier contient toutes les cartes du tableau, le filtre n'y change rien.
  const csv = join(s.root, 'kanban.csv');
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, csv);
  await page.locator('[data-view-export="kanban"]').click();
  const exportDialog = page.getByRole('dialog', { name: /Exporter la vue/ });
  await exportDialog.getByLabel('Format').selectOption('csv');
  await exportDialog.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(exportDialog).toBeHidden();
  expect(existsSync(csv)).toBe(true);
  const exported = readFileSync(csv, 'utf8');
  for (const title of ['Préparer la réunion', 'Écrire le rapport', 'Relire', 'Archiver', 'Clôturer le budget']) expect(exported).toContain(title);
  // Quitter le tableau pour une autre vue du projet : le filtre est gardé (TL3, D-84).
  await page.getByRole('tab', { name: 'Calendrier', exact: true }).click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect.poll(() => allShown(page)).toEqual(['A-2']);
  await expect(banner(page)).toContainText('4 cartes masquées par le filtre');
  // Un filtre actif puis une relance complète : plus de filtre.
  dlg = await filterOpen(page);
  await dlg.locator('#kanban-filter-text').fill('rapport');
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-2']);
  const next = await reopen(app, s, 'Projet filtres');
  await expect(next.page.locator('.kanban-card')).toHaveCount(5);
  await expect(banner(next.page)).toHaveCount(0);
  await next.app.close();
});

test('filtre et dépôt : une carte déposée entre deux cartes affichées reste juste après la précédente ; dépôt en tête, en bas, dans une colonne toute masquée, à sa place ; Alt + flèches', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet dépôt', 8);
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  const id = (ref: string) => items.find((i) => i.ref === ref)!.id;
  const visible = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Visible', color: 'vert' })).labels[0]!.id;
  // Huit cartes en « À faire » ; A-1, A-4 et A-6 portent « Visible » (trois cartes affichées : la fenêtre de 1024×700 px doit
  // garder atteignable le point de dépôt « en bas »), les cinq autres seront masquées par le filtre.
  for (const ref of ['A-1', 'A-4', 'A-6']) await api(page, 'label.attach', { itemId: id(ref), labelId: visible });
  const a9 = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Carte 9' });
  await api(page, 'label.attach', { itemId: a9.id, labelId: visible });
  await placeApi(page, projectId, a9.id, 'En cours');
  await expect(page.locator('.kanban-card')).toHaveCount(9);
  await expect.poll(() => chipTexts(page, 'A-6')).toEqual(['Visible']);

  const dlg = await filterOpen(page);
  await dlg.getByTestId('kanban-filter-labels').locator('label', { hasText: 'Visible' }).getByRole('checkbox').check();
  await filterClose(page);
  expect(await shownRefs(page)).toEqual(['A-1', 'A-4', 'A-6']);
  await expect(banner(page)).toContainText('5 cartes masquées par le filtre');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-col-header .count')).toHaveText('3 sur 8');

  /** Efface le filtre, relève l'ordre de toute la colonne, puis remet le filtre. */
  const orderCleared = async () => {
    await page.getByTestId('kanban-filter-clear').click();
    const order = await shownRefs(page);
    const again = await filterOpen(page);
    await again.getByTestId('kanban-filter-labels').locator('label', { hasText: 'Visible' }).getByRole('checkbox').check();
    await filterClose(page);
    return order;
  };

  // Déposer A-6 entre A-1 et A-4 (deux cartes masquées entre elles) : juste après la carte affichée qui précède, avant les masquées.
  await dragCardToPosition(page, 'A-6', { name: 'À faire', before: 'A-4' });
  await expect.poll(() => shownRefs(page)).toEqual(['A-1', 'A-6', 'A-4']);
  await expect(page.getByTestId('kanban-live')).toHaveText('A-6 est maintenant en position 2 sur 3 dans « À faire ».');
  expect(await orderCleared()).toEqual(['A-1', 'A-6', 'A-2', 'A-3', 'A-4', 'A-5', 'A-7', 'A-8']);

  // Dépôt en tête : avant la première carte affichée, donc en tête de la colonne entière
  // (la première carte d'une colonne se vise en haut de la colonne : `dragCardToColumn` lâche au-dessus du milieu de la première carte).
  await dragCardToColumn(page, 'A-4', { name: 'À faire' });
  await expect.poll(() => shownRefs(page)).toEqual(['A-4', 'A-1', 'A-6']);
  expect(await orderCleared()).toEqual(['A-4', 'A-1', 'A-6', 'A-2', 'A-3', 'A-5', 'A-7', 'A-8']);

  // Dépôt en bas : après la dernière carte affichée, en bas de la colonne entière ; les masquées gardent leur ordre.
  await dragCardToPosition(page, 'A-1', { name: 'À faire', bottom: true });
  await expect.poll(() => shownRefs(page)).toEqual(['A-4', 'A-6', 'A-1']);
  expect(await orderCleared()).toEqual(['A-4', 'A-6', 'A-2', 'A-3', 'A-5', 'A-7', 'A-8', 'A-1']);

  // Dépôt « à sa place affichée » : aucune écriture (aucun événement de changement de place).
  const reorders = await eventsOf(page, projectId, 'items.reordered');
  const before = await eventsOf(page, projectId);
  await dragCardToPosition(page, 'A-6', { name: 'À faire', before: 'A-1' });
  await page.waitForTimeout(500);
  expect(await eventsOf(page, projectId, 'items.reordered')).toBe(reorders);
  expect(await eventsOf(page, projectId)).toBe(before);
  expect(await shownRefs(page)).toEqual(['A-4', 'A-6', 'A-1']);

  // Alt + ↑ / ↓ enjambent les cartes masquées ; les annonces comptent les cartes affichées.
  const live = page.getByTestId('kanban-live');
  await card(page, 'A-6').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(live).toHaveText('A-6 est maintenant en position 1 sur 3 dans « À faire ».');
  await expect.poll(() => shownRefs(page)).toEqual(['A-6', 'A-4', 'A-1']);
  await expect(card(page, 'A-6').locator('.kanban-card-open')).toBeFocused();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => shownRefs(page)).toEqual(['A-4', 'A-6', 'A-1']);
  // Alt + → : colonne affichée voisine, en bas de la colonne entière.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page.locator('.kanban-col[aria-label="Colonne En cours"] .kanban-card[data-item-ref="A-6"]')).toBeVisible();
  await expect.poll(() => shownRefs(page, 'en_cours')).toEqual(['A-9', 'A-6']);
  await expect(live).toHaveText('A-6 est maintenant en position 2 sur 2 dans « En cours ».');
  await expect(card(page, 'A-6').locator('.kanban-card-open')).toBeFocused();

  // Dépôt dans une colonne dont toutes les cartes sont masquées (elle n'est pas vide) : la carte arrive en bas de la colonne entière.
  for (const title of ['Masquée 1', 'Masquée 2']) {
    const made = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title });
    await placeApi(page, projectId, made.id, 'Bloquée');
  }
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"] .kanban-col-header .count')).toHaveText('0 sur 2');
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"] .kanban-card')).toHaveCount(0);
  await dragCardToColumn(page, 'A-4', { name: 'Bloquée' });
  await expect.poll(() => shownRefs(page, 'bloquee')).toEqual(['A-4']);
  await expect(page.locator('.kanban-col[aria-label="Colonne Bloquée"] .kanban-col-header .count')).toHaveText('1 sur 3');
  await page.getByTestId('kanban-filter-clear').click();
  expect(await shownRefs(page, 'bloquee')).toEqual(['A-10', 'A-11', 'A-4']);
  await app.close();
});

test('filtre : une pose qui fait sortir la carte du filtre, ajout rapide masqué, deux tableaux d’un même projet', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const prepare = async (pg: Page) => {
    const draft = await api<{ key: string; version: string; definition: { views: unknown[]; name: string } }>(pg, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.deux', name: 'Méthode à deux tableaux' });
    const def = structuredClone(draft.definition);
    def.views.push({ key: 'kanban2', label: 'Kanban bis', kind: 'kanban', typeKeys: ['action'] });
    await api(pg, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await api(pg, 'methods.publish', { key: draft.key, version: draft.version });
  };
  const { app, page, projectId } = await setup(s, 'Projet deux tableaux', 3, /Méthode à deux tableaux/, 'action', prepare);
  const urgent = (await api<{ labels: { id: string }[] }>(page, 'label.create', { projectId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  const items = await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId });
  await api(page, 'label.attach', { itemId: items.find((i) => i.ref === 'A-1')!.id, labelId: urgent });
  await expect.poll(() => chipTexts(page, 'A-1')).toEqual(['Urgent']);

  // « Sans étiquette » : la pose d'une étiquette fait sortir la carte du filtre, et l'annonce le dit.
  let dlg = await filterOpen(page);
  await dlg.getByTestId('kanban-filter-no-label').check();
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-2', 'A-3']);
  await expect(banner(page)).toContainText('1 carte masquée par le filtre');
  dlg = await openLabels(page, 'A-2');
  await setLabelRow(dlg.locator('[data-label-row="Urgent"] input[type="checkbox"]'));
  await expect.poll(() => allShown(page)).toEqual(['A-3']);
  await expect(page.getByTestId('kanban-live')).toContainText('A-2 n’est plus affichée : elle ne correspond plus au filtre.');
  await expect(banner(page)).toContainText('2 cartes masquées par le filtre');
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
  await page.getByTestId('kanban-filter-clear').click();

  // Ajout rapide avec un filtre qui masque la carte créée : le message le dit, et le bandeau compte une carte de plus.
  dlg = await filterOpen(page);
  await dlg.locator('#kanban-filter-text').fill('Carte');
  await filterClose(page);
  await expect(banner(page)).toContainText('Le filtre est actif : aucune carte n’est masquée');
  await page.locator('.kanban-col[aria-label="Colonne À faire"]').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Autre sujet');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('kanban-live')).toHaveText('A-4 a été ajoutée, mais le filtre la masque.');
  await expect(banner(page)).toContainText('1 carte masquée par le filtre');
  await expect.poll(() => allShown(page)).toEqual(['A-1', 'A-2', 'A-3']);

  // Deux tableaux d'un même projet : le filtre est commun au projet (TL3, D-84) — le second tableau le montre, et ce qui y est
  // changé se retrouve dans le premier.
  await page.getByRole('tab', { name: 'Kanban bis' }).click();
  await expect(banner(page)).toContainText('1 carte masquée par le filtre');
  dlg = await filterOpen(page);
  await dlg.locator('#kanban-filter-text').fill('Autre');
  await filterClose(page);
  await expect.poll(() => allShown(page)).toEqual(['A-4']);
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect.poll(() => allShown(page)).toEqual(['A-4']);
  await expect(banner(page)).toContainText('3 cartes masquées par le filtre');
  await app.close();
});

/* ----------------------------------------------------------------------------------------------- Limite de cartes (7a) */

const col = (page: Page, state: string) => page.locator(`.kanban-col[aria-label="Colonne ${START_COLUMN[state] ?? state}"]`);
const countOf = (page: Page, state: string) => col(page, state).locator('.kanban-col-header .count');
const limitDialog = (page: Page, name: string) => page.getByRole('dialog', { name: `Limite de cartes de la colonne « ${name} »` });
const setLimitUi = async (page: Page, state: string, name: string, value: string) => {
  await openLimitDialog(page, name); // TL2 : la porte est l'entrée « Limite de cartes… » du menu de la colonne
  const dlg = limitDialog(page, name);
  await expect(dlg).toBeVisible();
  await dlg.locator('#kanban-limit-field').fill(value);
  await dlg.getByTestId('kanban-limit-save').click();
  await expect(dlg).toBeHidden();
};

test('limite de cartes : régler, lire « atteinte » et « dépassée » avec l’annonce, retirer ; elle survit à la relance et au renommage de la colonne ; le filtre ne change pas le décompte', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page, projectId } = await setup(s, 'Projet limite', 5);
  await expect(countOf(page, 'en_cours')).toHaveText('0');
  await expect(columnMenuButton(page, 'En cours')).toHaveAccessibleName('Menu de la colonne « En cours »'); // le menu de la colonne porte « Limite de cartes… »

  // 1. Régler 2 sur « En cours » : « 0 carte sur 2 », aucun signal.
  await openLimitDialog(page, 'En cours');
  const dlg = limitDialog(page, 'En cours');
  await expect(dlg).toContainText('Une limite n’empêche rien : elle vous prévient quand elle est atteinte ou dépassée.');
  await expect(dlg.getByTestId('kanban-limit-remove')).toHaveCount(0);
  await shot(page, 'd2a-limite-fenetre');
  await dlg.locator('#kanban-limit-field').fill('0');
  await dlg.getByTestId('kanban-limit-save').click();
  await expect(dlg.getByTestId('kanban-limit-error')).toHaveText('La limite est un nombre entier de 1 à 999.');
  await dlg.locator('#kanban-limit-field').fill('2');
  await dlg.getByTestId('kanban-limit-save').click();
  await expect(dlg).toBeHidden();
  await expect(countOf(page, 'en_cours')).toHaveText('0 carte sur 2');
  await expect(countOf(page, 'en_cours')).toHaveAttribute('data-limit-state', 'below');

  // 2. Deux cartes : « 2 cartes sur 2 : limite atteinte », l'annonce se lit.
  await dragCardToColumn(page, 'A-1', { name: 'En cours' });
  await expect(countOf(page, 'en_cours')).toHaveText('1 carte sur 2');
  await expect(page.getByTestId('kanban-live')).not.toContainText('limite');
  await dragCardToColumn(page, 'A-2', { name: 'En cours' });
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 2 : limite atteinte');
  await expect(countOf(page, 'en_cours')).toHaveAttribute('data-limit-state', 'reached');
  await expect(page.getByTestId('kanban-live')).toContainText('« En cours » a atteint sa limite : 2 cartes sur 2.');
  await shot(page, 'd2a-limite-atteinte');

  // 3. Sortir une carte : l'en-tête redevient « sur 2 », l'annonce de limite disparaît.
  await dragCardToColumn(page, 'A-2', { name: 'À faire' });
  await expect(countOf(page, 'en_cours')).toHaveText('1 carte sur 2');
  await expect(page.getByTestId('kanban-live')).not.toContainText('limite');

  // 4. Dépassée (par un rangement fait hors du tableau, qui ne demande rien) : « 2 cartes sur 1 : limite dépassée ».
  await setLimitUi(page, 'en_cours', 'En cours', '1');
  await expect(countOf(page, 'en_cours')).toHaveText('1 carte sur 1 : limite atteinte');
  const items = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const a3 = items.find((i) => i.ref === 'A-3')!;
  await placeApi(page, projectId, a3.id, 'En cours');
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 1 : limite dépassée');
  await expect(countOf(page, 'en_cours')).toHaveAttribute('data-limit-state', 'exceeded');
  await shot(page, 'd2a-limite-depassee');

  // 5. Elle survit au renommage et au déplacement de la colonne, et à la relance complète ; masquer et regrouper n'existent plus (refusés).
  const doingId = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns.find((c) => c.label === 'En cours')!.id;
  await api(page, 'board.updateColumn', { projectId, id: doingId, label: 'Je m’en occupe' });
  await expect(col(page, 'Je m’en occupe').locator('.kanban-col-header > span').first()).toHaveText('Je m’en occupe');
  await expect(countOf(page, 'Je m’en occupe')).toHaveText('2 cartes sur 1 : limite dépassée');
  await expect(api(page, 'board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'bloquee', hidden: true })).rejects.toThrow('masquer et regrouper n’existent plus');
  await expect(api(page, 'board.resetDisplay', { projectId, viewKey: 'kanban' })).rejects.toThrow('masquer et regrouper n’existent plus');
  await api(page, 'board.updateColumn', { projectId, id: doingId, label: 'En cours' });
  await expect(col(page, 'en_cours').locator('.kanban-col-header > span').first()).toHaveText('En cours');
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 1 : limite dépassée');
  ({ app, page } = await reopen(app, s, 'Projet limite'));
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 1 : limite dépassée');

  // 6. Un filtre ne change pas ce que la limite compte : « 1 affichée · 2 cartes sur 1 : limite dépassée ».
  const dlgFilter = await filterOpen(page);
  await dlgFilter.locator('#kanban-filter-text').fill('Carte 3');
  await filterClose(page);
  await expect(countOf(page, 'en_cours')).toHaveText('1 affichée · 2 cartes sur 1 : limite dépassée');
  await page.getByTestId('kanban-filter-clear').click();

  // 7. Changer la limite, puis la retirer : l'en-tête revient au nombre seul.
  await setLimitUi(page, 'en_cours', 'En cours', '5');
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 5');
  await openLimitDialog(page, 'En cours');
  await expect(limitDialog(page, 'En cours').locator('#kanban-limit-field')).toHaveValue('5');
  await limitDialog(page, 'En cours').getByTestId('kanban-limit-remove').click();
  await expect(limitDialog(page, 'En cours')).toBeHidden();
  await expect(countOf(page, 'en_cours')).toHaveText('2');
  await expect(countOf(page, 'en_cours')).not.toHaveAttribute('data-limit-state', /.+/);
  expect((await api<{ limits: unknown[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).limits).toEqual([]);
  await app.close();
});

test('limite de cartes sur un tableau libre : réglée sur une colonne, disparaît avec la colonne ; colonne provisoire : « Créez d’abord une colonne »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet libre limite', 2, /Tableau libre/, 'carte');
  // Aucune colonne : la colonne provisoire dit de créer d'abord une colonne, aucun bouton de limite.
  await expect(page.getByTestId('kanban-limit-first')).toHaveText('Créez d’abord une colonne');
  await expect(page.getByTestId('kanban-limit-open')).toHaveCount(0);
  await page.getByTestId('kanban-start-columns').click();
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  const cols = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns;
  const doing = cols.find((c) => c.label === 'En cours')!;
  const done = cols.find((c) => c.label === 'Fait')!;
  const freeCol = (id: string) => page.locator(`.kanban-col[data-column-id="${id}"]`);
  await openLimitDialog(page, 'En cours');
  const dlg = limitDialog(page, 'En cours');
  await dlg.locator('#kanban-limit-field').fill('3');
  await dlg.getByTestId('kanban-limit-save').click();
  await expect(freeCol(doing.id).locator('.kanban-col-header .count')).toHaveText('0 carte sur 3');
  await openLimitDialog(page, 'Fait');
  await limitDialog(page, 'Fait').locator('#kanban-limit-field').fill('1');
  await limitDialog(page, 'Fait').getByTestId('kanban-limit-save').click();
  await expect(freeCol(done.id).locator('.kanban-col-header .count')).toHaveText('0 carte sur 1');
  expect((await api<{ limits: { limit: number }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).limits.map((l) => l.limit).sort()).toEqual([1, 3]);
  // T4b (D-87) : « Retirer » n'existe plus, la colonne s'archive. Archivée, elle quitte le tableau mais garde sa limite (rien n'est
  // perdu) ; la limite d'un retrait n'existe plus que pour le rejeu d'un poste ancien (essais d'intégration).
  await api(page, 'board.archiveColumn', { projectId, viewKey: 'kanban', id: doing.id });
  await expect(page.locator('.kanban-col')).toHaveCount(2);
  expect((await api<{ limits: { columnKey: string; limit: number }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).limits.sort((a, b) => a.limit - b.limit)).toEqual([{ columnKey: done.id, limit: 1 }, { columnKey: doing.id, limit: 3 }]);
  await shot(page, 'd2a-limite-tableau-libre');
  await app.close();
});

/* ----------------------------------------------------------------------------------------------- Confirmation (7b) */

const confirmDialog = (page: Page) => page.getByRole('dialog', { name: 'Limite de cartes' });
const eventsCount = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;

/** Méthode d'essai publiée par l'API : la Méthode simple dont le flux des actions déclare ses passages (D1B, modèle). */
async function publishRulesMethod(page: Page): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.regles', name: 'Méthode à passages déclarés' });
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

test('limite : un geste du tableau qui ajoute une carte à une colonne pleine demande d’abord ; Annuler n’écrit rien ; réordonner et sortir ne demandent rien', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet confirmation', 6);
  await setLimitUi(page, 'en_cours', 'En cours', '2');
  await dragCardToColumn(page, 'A-1', { name: 'En cours' });
  await dragCardToColumn(page, 'A-2', { name: 'En cours' });
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 2 : limite atteinte');
  // Réordonner dans la colonne et la sortir d'une carte ne demandent rien : aucune fenêtre.
  await dragCardToPosition(page, 'A-2', { name: 'En cours', bottom: true });
  await expect(confirmDialog(page)).toHaveCount(0);
  await dragCardToColumn(page, 'A-2', { name: 'À faire' });
  await expect(confirmDialog(page)).toHaveCount(0);
  await expect(countOf(page, 'en_cours')).toHaveText('1 carte sur 2');
  await dragCardToColumn(page, 'A-2', { name: 'En cours' });
  await expect(confirmDialog(page)).toHaveCount(0);
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 2 : limite atteinte');

  // 1. Glisser une troisième carte : la confirmation précède toute écriture ; « Annuler » laisse la carte en place.
  const eventsBefore = await eventsCount(page, projectId);
  await dragCardToColumn(page, 'A-3', { name: 'En cours' });
  const dlg = confirmDialog(page);
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('La colonne « En cours » a déjà atteint sa limite (2 cartes sur 2). Placer quand même A-3 ici ?');
  await expect(dlg.getByRole('button', { name: 'Placer quand même' })).toBeVisible();
  await shot(page, 'd2a-limite-confirmation');
  expect(await eventsCount(page, projectId)).toBe(eventsBefore);
  await dlg.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(dlg).toBeHidden();
  await expect(card(page, 'A-3').locator('xpath=ancestor::section')).toHaveAttribute('aria-label', 'Colonne À faire');
  expect(await eventsCount(page, projectId)).toBe(eventsBefore);
  await expect(countOf(page, 'en_cours')).toHaveText('2 cartes sur 2 : limite atteinte');
  // « Placer quand même » : la carte est placée, l'en-tête dit « dépassée » et l'annonce le dit.
  await dragCardToColumn(page, 'A-3', { name: 'En cours' });
  await confirmDialog(page).getByRole('button', { name: 'Placer quand même' }).click();
  await expect(confirmDialog(page)).toBeHidden();
  await expect(countOf(page, 'en_cours')).toHaveText('3 cartes sur 2 : limite dépassée');
  await expect(page.getByTestId('kanban-live')).toContainText('« En cours » dépasse sa limite : 3 cartes sur 2.');

  // 2. Alt + → : même confirmation (« dépasse déjà »), au clavier seul, focus gardé sur la carte.
  await card(page, 'A-4').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(confirmDialog(page)).toContainText('La colonne « En cours » dépasse déjà sa limite (3 cartes sur 2). Placer quand même A-4 ici ?');
  await page.keyboard.press('Tab');
  await expect(confirmDialog(page).getByRole('button', { name: 'Placer quand même' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirmDialog(page)).toBeHidden();
  await expect(countOf(page, 'en_cours')).toHaveText('4 cartes sur 2 : limite dépassée');
  await expect(card(page, 'A-4').locator('.kanban-card-open')).toBeFocused();

  // 3. Ajout rapide dans cette colonne : la confirmation précède la création ; « Annuler » ne crée aucune carte.
  const before = (await api<unknown[]>(page, 'items.list', { projectId })).length;
  await col(page, 'en_cours').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await col(page, 'en_cours').getByLabel('Titre de la carte').fill('Carte rapide');
  await page.keyboard.press('Enter');
  await expect(confirmDialog(page)).toContainText('Placer quand même la carte « Carte rapide » ici ?');
  expect((await api<unknown[]>(page, 'items.list', { projectId })).length).toBe(before);
  await confirmDialog(page).getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(confirmDialog(page)).toBeHidden();
  expect((await api<unknown[]>(page, 'items.list', { projectId })).length).toBe(before);
  await page.keyboard.press('Enter');
  await confirmDialog(page).getByRole('button', { name: 'Placer quand même' }).click();
  await expect.poll(async () => (await api<unknown[]>(page, 'items.list', { projectId })).length).toBe(before + 1);
  await expect(countOf(page, 'en_cours')).toHaveText('5 cartes sur 2 : limite dépassée');

  // 4. Tout ce qui ne passe pas par le tableau ne demande rien : l'en-tête dit l'état après coup.
  const items = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const a5 = items.find((i) => i.ref === 'A-5')!;
  await placeApi(page, projectId, a5.id, 'En cours');
  await expect(countOf(page, 'en_cours')).toHaveText('6 cartes sur 2 : limite dépassée');
  await expect(confirmDialog(page)).toHaveCount(0);
  await app.close();
});

test('limite : le glisser ne demande plus de commentaire ni ne refuse le passage (K-LIBRE) : la confirmation de limite est la seule fenêtre ; l’ajout rapide dans une colonne pleine demande d’abord', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet passages', 4, /Méthode à passages déclarés/, 'action', publishRulesMethod);
  const items = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const ref = (r: string) => items.find((i) => i.ref === r)!;
  // « Terminée » limitée à 1 carte, déjà pleine : la première carte y est rangée (son étape reste celle d'avant).
  await placeApi(page, projectId, ref('A-1').id, 'Terminée');
  await setLimitUi(page, 'terminee', 'Terminée', '1');
  await expect(countOf(page, 'terminee')).toHaveText('1 carte sur 1 : limite atteinte');

  // 1. « En cours » → « Terminée » demandait un commentaire à la méthode : le tableau ne le demande plus. UNE seule fenêtre, la
  //    confirmation de limite, sans « Commentaire obligatoire » ; la carte garde son étape et aucun passage n'est tracé.
  const a2 = ref('A-2');
  await dragCardToColumn(page, 'A-2', { name: 'Terminée' });
  const dlg = confirmDialog(page);
  await expect(dlg).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(dlg).not.toContainText('Commentaire obligatoire');
  await expect(dlg).toContainText('La colonne « Terminée » a déjà atteint sa limite (1 carte sur 1). Placer quand même A-2 ici ?');
  await shot(page, 'd2a-limite-commentaire');
  await dlg.getByRole('button', { name: 'Placer quand même' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(countOf(page, 'terminee')).toHaveText('2 cartes sur 1 : limite dépassée');
  expect(await api(page, 'items.get', { id: a2.id })).toMatchObject({ state: 'a_faire', rev: a2.rev });
  expect((await api<{ action: string }[]>(page, 'history.list', { entityId: a2.id })).filter((e) => e.action === 'transitioned')).toHaveLength(0);

  // 2. Un passage que la méthode ne déclare pas (« À faire » → « Bloquée ») n'est plus refusé : le tableau demande seulement
  //    la limite, quand la colonne visée est pleine.
  await setLimitUi(page, 'bloquee', 'Bloquée', '1');
  const pre = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Déjà rangée', fields: { responsable: 'Alex' } });
  await placeApi(page, projectId, pre.id, 'Bloquée');
  await expect(countOf(page, 'bloquee')).toHaveText('1 carte sur 1 : limite atteinte');
  await dragCardToColumn(page, 'A-3', { name: 'Bloquée' });
  await expect(confirmDialog(page)).toContainText('Placer quand même A-3 ici ?');
  await expect(page.getByText('Cette étape n’est pas permise par votre méthode')).toHaveCount(0);
  await confirmDialog(page).getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(card(page, 'A-3').locator('xpath=ancestor::section')).toHaveAttribute('aria-label', 'Colonne À faire');
  await expect(countOf(page, 'bloquee')).toHaveText('1 carte sur 1 : limite atteinte');

  // 3. Ajout rapide. (a) La première colonne reçoit la carte sans confirmation le temps du geste, même quand elle est pleine :
  await setLimitUi(page, 'a_faire', 'À faire', '1');
  await expect(countOf(page, 'a_faire')).toHaveText('2 cartes sur 1 : limite dépassée');
  await col(page, 'en_cours').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await col(page, 'en_cours').getByLabel('Titre de la carte').fill('Vers En cours');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0); // « En cours » n'a pas de limite, « À faire » n'est pas la colonne visée
  await expect.poll(() => shownRefs(page, 'en_cours')).toContain('A-6');
  await expect(countOf(page, 'a_faire')).toHaveText('2 cartes sur 1 : limite dépassée'); // la carte est partie : la première colonne est revenue à son nombre
  //    (b) Une colonne pleine : la confirmation précède la création, puis la carte arrive dans la colonne choisie, à l'étape de départ.
  await page.keyboard.press('Escape');
  await col(page, 'terminee').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await col(page, 'terminee').getByLabel('Titre de la carte').fill('Vers Terminée');
  await page.keyboard.press('Enter');
  await expect(confirmDialog(page)).toContainText('Placer quand même la carte « Vers Terminée » ici ?');
  await confirmDialog(page).getByRole('button', { name: 'Placer quand même' }).click();
  await expect.poll(() => shownRefs(page, 'terminee')).toContain('A-7');
  await expect(page.getByText(/A-7 a été ajoutée dans « À faire »/)).toHaveCount(0);
  await expect(card(page, 'A-7').locator('[data-testid="kanban-card-step"]')).toHaveText('Statut « À faire »');
  await expect(countOf(page, 'terminee')).toHaveText('3 cartes sur 1 : limite dépassée');
  await app.close();
});

test('limite : un type à champ obligatoire passe par la fiche complète, hors du tableau : aucune confirmation, constat écrit', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const prepare = async (pg: Page) => {
    const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(pg, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.obligatoire', name: 'Méthode à champ obligatoire' });
    const def = structuredClone(draft.definition);
    def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'responsable')!.required = true;
    await api(pg, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await api(pg, 'methods.publish', { key: draft.key, version: draft.version });
  };
  const { app, page } = await setup(s, 'Projet obligatoire', 2, /Méthode à champ obligatoire/, 'action', prepare, { responsable: 'Alex' });
  await setLimitUi(page, 'a_faire', 'À faire', '1');
  await expect(countOf(page, 'a_faire')).toHaveText('2 cartes sur 1 : limite dépassée');
  await col(page, 'a_faire').getByRole('button', { name: '+ Ajouter une carte' }).click();
  await col(page, 'a_faire').getByLabel('Titre de la carte').fill('Avec responsable');
  await page.keyboard.press('Enter');
  // La fiche complète s'ouvre, titre déjà saisi : aucune confirmation de limite (le geste sort du tableau).
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Avec responsable');
  await expect(confirmDialog(page)).toHaveCount(0);
  await app.close();
});

test('limite : un tableau libre demande aussi avant de ranger une carte dans une colonne pleine', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet libre confirmation', 3, /Tableau libre/, 'carte');
  await page.getByTestId('kanban-start-columns').click();
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  const cols = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns;
  const doing = cols.find((c) => c.label === 'En cours')!;
  const freeCol = (id: string) => page.locator(`.kanban-col[data-column-id="${id}"]`);
  await openLimitDialog(page, 'En cours');
  await limitDialog(page, 'En cours').locator('#kanban-limit-field').fill('1');
  await limitDialog(page, 'En cours').getByTestId('kanban-limit-save').click();
  await dragCardToPosition(page, 'C-1', { id: doing.id, bottom: true });
  await expect(freeCol(doing.id).locator('.kanban-col-header .count')).toHaveText('1 carte sur 1 : limite atteinte');
  await dragCardToPosition(page, 'C-2', { id: doing.id, bottom: true });
  await expect(confirmDialog(page)).toContainText('La colonne « En cours » a déjà atteint sa limite (1 carte sur 1). Placer quand même C-2 ici ?');
  await confirmDialog(page).getByRole('button', { name: 'Placer quand même' }).click();
  await expect(freeCol(doing.id).locator('.kanban-col-header .count')).toHaveText('2 cartes sur 1 : limite dépassée');
  await app.close();
});

/* ----------------------------------------------------------------------------------------------- Copie partielle */
// `copie-partielle.spec.ts` ne vérifie que `.kanban-add` (l. 177-179) : il ne peut rien prouver pour les étiquettes, le filtre
// ni la limite. Ce cas, avec le même harnais (point réel, second poste à portée « partie »), est la preuve e2e de la copie.

const BOOTSTRAP = 'jeton-amorcage-e2e-d2a-0123456789-abcd';
const children: ChildProcess[] = [];
test.afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
});

function startPoint(root: string, archive: string): Promise<number> {
  const script = join(root, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [script], {
      // Windows : redondant sous Node (libuv recopie du parent SYSTEMROOT, TEMP, PATH, USERPROFILE, WINDIR… quand l'environnement fourni ne les contient pas) ; explicite par prudence.
      env: { PATH: process.env.PATH ?? '', ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? '', TEMP: process.env.TEMP ?? '', TMP: process.env.TMP ?? '' } : {}), POS_SYNC_TOKEN: BOOTSTRAP, POS_SYNC_DATA: join(root, 'point'), POS_SYNC_ARCHIVE: archive },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    let output = '';
    const onData = (d: Buffer) => {
      output += String(d);
      const m = /LISTENING (\d+)/.exec(output);
      if (m) done(Number(m[1]));
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => fail(new Error(`point arrêté (${code}) : ${output}`)));
  });
}

const navTo = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('copie partielle : la vue Kanban n’y est pas proposée ; ni pastille, ni commande d’étiquette, de filtre ou de limite', async () => {
  test.setTimeout(180_000);
  const sA = sandbox();
  const { app: appA, page: pageA } = await launch(sA);
  await pageA.getByLabel('Nom de l’espace').fill('Équipe');
  await pageA.getByLabel('Dossier de l’espace').fill(join(sA.workspaces, 'Equipe'));
  await pageA.getByLabel('Votre nom').fill('Camille Test');
  await pageA.getByRole('button', { name: 'Créer l’espace' }).click();
  await navTo(pageA, 'Projets');
  await pageA.getByRole('button', { name: 'Nouveau projet' }).click();
  await pageA.getByRole('radio', { name: /Méthode simple/ }).check();
  await pageA.getByRole('button', { name: 'Continuer' }).click();
  await pageA.getByLabel('Nom du projet').fill('Alpha');
  await pageA.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(pageA.getByRole('heading', { name: /Alpha/ })).toBeVisible();
  const alphaId = (await api<{ id: string; name: string }[]>(pageA, 'projects.list', {})).find((p) => p.name === 'Alpha')!.id;
  const action = await api<{ id: string }>(pageA, 'items.create', { projectId: alphaId, typeKey: 'action', title: 'Poser la première pierre' });
  const urgent = (await api<{ labels: { id: string }[] }>(pageA, 'label.create', { projectId: alphaId, name: 'Urgent', color: 'rouge' })).labels[0]!.id;
  await api(pageA, 'label.attach', { itemId: action.id, labelId: urgent });

  await navTo(pageA, 'Membres et rôles');
  await passerEnEquipe(pageA);
  await pageA.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(pageA, 'Max');
  await pageA.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await pageA.getByRole('button', { name: 'Nouveau rôle…' }).click();
  let dialog = pageA.getByRole('dialog');
  await dialog.getByLabel('Nom du rôle').fill('Lecture des actions');
  await dialog.getByRole('button', { name: 'Créer le rôle' }).click();
  dialog = pageA.getByRole('dialog', { name: 'Rôle « Lecture des actions »' });
  await dialog.getByLabel('Ce qui est accordé').selectOption('nature');
  await dialog.getByLabel('Nature', { exact: true }).selectOption('read');
  await dialog.getByLabel('Portée', { exact: true }).selectOption('type');
  await dialog.getByLabel('Projet (facultatif)').selectOption({ label: 'Alpha' });
  await dialog.getByLabel('Clé du type d’objet').fill('action');
  await dialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog).toBeHidden();
  await pageA.getByRole('tab', { name: 'Attributions' }).click();
  await pageA.getByLabel('Compte', { exact: true }).selectOption({ label: 'Max' });
  await pageA.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Lecture des actions' });
  await pageA.getByRole('button', { name: 'Attribuer' }).click();

  const archive = join(sA.root, 'etat-initial.zip');
  await api(pageA, 'backup.create', { destination: archive });
  const port = await startPoint(sA.root, archive);
  await api(pageA, 'sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
  const accounts = await api<{ id: string; name: string }[]>(pageA, 'access.accounts', {});
  const maxId = accounts.find((a) => a.name === 'Max')!.id;
  const issued = await api<{ token: string }>(pageA, 'sync.issueAccountToken', { accountId: maxId, bootstrapToken: BOOTSTRAP });

  const sB = sandbox();
  const { app: appB, page: pageB } = await launch(sB);
  try {
    await ensureTestVault(pageB);
    await api(pageB, 'sync.join', { url: `http://127.0.0.1:${port}`, profile: 'poste', token: issued.token, directory: join(sB.workspaces, 'Rejoint') });
    await api(pageB, 'sync.syncNow', {});
    await prendreCompte(pageB, 'Max', 'code-max');
    await expect.poll(async () => (await api<unknown[]>(pageB, 'projects.list', {})).length, { timeout: 30_000 }).toBe(1);
    await navTo(pageB, 'Projets');
    await pageB.locator('.project-card', { hasText: 'Alpha' }).click();
    await expect(pageB.locator('.page-project')).toHaveAttribute('data-partial', 'copy');
    // Constat : une copie partielle ne propose pas la vue Kanban (`projectNavAdapter`, vues « honnêtes » seulement) ; les
    // étiquettes, le filtre et la limite n'y sont donc pas atteignables. On le prouve sur la page entière, onglet par onglet.
    const tablist = pageB.getByRole('tablist', { name: 'Rubriques du projet' });
    await expect(tablist.getByRole('tab', { name: 'Kanban' })).toHaveCount(0);
    for (const name of ['Actions', 'Planning', 'Calendrier', 'Historique']) {
      await tablist.getByRole('tab', { name, exact: true }).click();
      await expect(pageB.locator('.kanban-col, .kanban-card')).toHaveCount(0);
      await expect(pageB.locator('.kanban-label')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-labels')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-labels-open')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-labels-limited')).toHaveCount(0);
      // TL3 (D-63) : le filtre commun fonctionne sur les éléments rendus d'une copie partielle (aucune lecture de plus) ; sans filtre, aucun bandeau.
      await expect(pageB.getByTestId('kanban-filter-open')).toHaveCount(name === 'Historique' ? 0 : 1);
      await expect(pageB.getByTestId('kanban-filter-banner')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-limit-open')).toHaveCount(0);
      await expect(pageB.getByTestId('kanban-col-menu')).toHaveCount(0); // TL2 : ni menu de colonne, donc aucune entrée « Limite de cartes… »
      await expect(pageB.locator('[data-limit-state]')).toHaveCount(0);
    }
    // Aucune étiquette ni pose n'est arrivée sur ce poste (constat de l'étape 3 : portée « objet » ou « type » = rien reçu).
    expect(await api<unknown[]>(pageB, 'items.list', { projectId: (await api<{ id: string }[]>(pageB, 'projects.list', {}))[0]!.id })).toHaveLength(1);
    await shot(pageB, 'd2a-copie-partielle-tableau');
  } finally {
    await appB.close();
    await appA.close();
  }
});
