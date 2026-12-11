/**
 * Tranche l3-6 (D-293 Q28) — « Kanban : déplacer une carte change son statut, au choix du chef de projet pour ce projet ». Souris réelle
 * (glisser HTML5 natif) et clavier, sur l'application construite ; chaque `launch` est suivi de `applyHostedDisplay`. Lancé par
 * `PROJECT_OS_REQUIRE_ACCESS=1`. Données fictives (Claire, Marie Martin).
 *
 * (a) bandeau à la première ouverture, « Oui », glisser T-1 « À faire » → « En cours » : la carte, l'API, le tableau de bord, le point
 *     d'avancement et l'historique disent « En cours » ; (b) refus : passage non prévu, condition `linked` puis exception justifiée (S09),
 *     commentaire exigé ; (c) Alt + ↑ réordonne seulement, Alt + → change le statut, focus rendu, refus au clavier et « Fermer » ; (d) colonne libre : statut inchangé ;
 *     (e) statut changé dans la fiche : la carte change de colonne sans écriture `board.*` ; (h) panne : version concurrente ;
 *     (f) retour à « Non » ; (g) relance ; (j) tableau sans statuts communs ; (i) espace d'équipe simulé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, sansCodeSurCePoste, shot, type Sandbox } from './app';
import { applyHostedDisplay, dragCardToColumn } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { TERMINER_MESSAGE, methodeL36 } from '../fixtures/mandat-l3-6/methode';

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

const BOARD = 'Tableau des tâches';
const VIEW = 'tableau_taches';

async function createSpace(s: Sandbox, name: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  return { app, page };
}

async function openProject(page: Page, name: string, tab = BOARD) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: name }).first().click();
  await ongletProjet(page, tab, { exact: true });
}

const cardsIn = (page: Page, name: string) => page.locator(`.kanban-col[aria-label="Colonne ${name}"] .kanban-card .ref`).allTextContents();
const live = (page: Page) => page.getByTestId('kanban-live');
const question = (page: Page) => page.getByTestId('kanban-status-question');
const refusal = (page: Page) => page.getByTestId('kanban-transition-refusal');
const stateOf = async (page: Page, id: string) => (await api<{ state: string }>(page, 'items.get', { id })).state;
const historyActions = async (page: Page, projectId: string) => (await api<{ action: string; entityId: string }[]>(page, 'history.list', { projectId, limit: 300 })).map((e) => e.action);

async function avancement(page: Page): Promise<string> {
  await ongletProjet(page, 'Tableau de bord');
  const text = (await page.locator('[data-cockpit="avancement"]').textContent()) ?? '';
  await ongletProjet(page, BOARD, { exact: true });
  return text;
}

async function reopen(app: ElectronApplication, s: Sandbox, projectName: string) {
  await app.close();
  const next = await launch(s);
  await applyHostedDisplay(next.app);
  await next.page.getByRole('button', { name: projectName }).first().click();
  await ongletProjet(next.page, BOARD, { exact: true });
  return next;
}

test('« Oui » : glisser et clavier changent le statut comme la fiche ; refus, exception, commentaire, panne ; retour à « Non » ; relance', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  let { app, page } = await createSpace(s, 'Statuts au tableau');
  const def: MethodDefinition = methodeL36();
  await api(page, 'methods.importDefinition', { definition: def });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: def.key });
  const projectId = projet.id;
  const tache = (title: string) => api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'tache', title, fields: { responsable: 'Claire' } });
  const t1 = await tache('Maquette de la page d’accueil');
  const t2 = await tache('Recette des formulaires');
  const t3 = await tache('Ancienne bannière');
  const t4 = await tache('Mise en ligne');
  expect([t1.ref, t2.ref, t3.ref, t4.ref]).toEqual(['T-1', 'T-2', 'T-3', 'T-4']);
  await openProject(page, 'Refonte du site');
  await expect(page.locator('.kanban-card')).toHaveCount(4);

  // (a) Première ouverture : le bandeau, non bloquant, avec son aperçu ; le tableau est encore un rangement.
  await expect(question(page)).toBeVisible();
  await expect(question(page)).toContainText('Déplacer une carte doit-il changer le statut de l’action et l’avancement du projet ?');
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'attente');
  await shot(page, 'l3-6-bandeau-premiere-utilisation');
  const before = await avancement(page);
  await question(page).getByRole('button', { name: 'Oui, le statut suit la colonne' }).click();
  await expect(question(page)).toBeHidden();
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'oui');
  await expect(page.getByTestId('kanban-status-line')).toHaveText('Déplacer une carte change son statut (choix du chef de projet)');

  await dragCardToColumn(page, 'T-1', { name: 'En cours' });
  await expect.poll(() => stateOf(page, t1.id)).toBe('en_cours');
  await expect(live(page)).toHaveText(/T-1 passe à « En cours » ; position 1 sur 1 dans « En cours »\./);
  await expect.poll(() => cardsIn(page, 'En cours')).toEqual(['T-1']);
  await expect(page.locator('.kanban-card[data-item-ref="T-1"] [data-testid="kanban-card-step"]')).toHaveText('Statut « En cours »');
  // Liste des éléments (même lecture que la vue Liste) et point d'avancement : le statut et sa catégorie au jour du point.
  const list = await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId });
  expect(list.find((i) => i.ref === 'T-1')!.state).toBe('en_cours');
  const point = await api<{ snapshot: { ref: string; category: string | null }[] }>(page, 'report.create', { projectId, reportDate: '2026-12-08', weather: 'good', weatherNote: 'Comité du lundi' });
  expect(point.snapshot.find((x) => x.ref === 'T-1')?.category).toBe('active');
  const history = await historyActions(page, projectId);
  expect(history).toContain('board.statusChoiceSet');
  expect(history).toContain('transitioned');
  await shot(page, 'l3-6-carte-passee-en-cours');

  // (b) Passage non prévu : la carte reste, le motif est dit.
  await dragCardToColumn(page, 'T-2', { name: 'Terminée' });
  await expect(refusal(page)).toContainText('T-2 ne peut pas passer de « À faire » à « Terminée » : la méthode ne prévoit pas ce passage. La carte reste dans « À faire ».');
  expect(await stateOf(page, t2.id)).toBe('a_faire');
  await refusal(page).getByRole('button', { name: 'Fermer' }).click();
  await expect(refusal(page)).toBeHidden();

  // (b) S09 : condition `linked` (aucun document relié) → refus avec la raison, puis « Exception justifiée… » avec un motif.
  await dragCardToColumn(page, 'T-1', { name: 'Terminée' });
  await expect(refusal(page)).toContainText(TERMINER_MESSAGE);
  expect(await stateOf(page, t1.id)).toBe('en_cours');
  await refusal(page).getByRole('button', { name: 'Exception justifiée…' }).click();
  const derog = page.getByRole('dialog', { name: 'T-1 : passer à « Terminée »' });
  await derog.getByLabel(/Motif de l’exception justifiée/).fill('Maquette validée en réunion, document à venir.');
  await shot(page, 'l3-6-exception-justifiee');
  await derog.getByRole('button', { name: 'Passer avec une exception justifiée' }).click();
  await expect.poll(() => stateOf(page, t1.id)).toBe('terminee');
  await expect.poll(() => cardsIn(page, 'Terminée')).toEqual(['T-1']);
  expect(await avancement(page)).not.toBe(before);

  // (b) Commentaire exigé (« Annuler » de la méthode) : la fenêtre de commentaire, puis le passage.
  await dragCardToColumn(page, 'T-3', { name: 'Annulée' });
  const comment = page.getByRole('dialog', { name: 'T-3 : passer à « Annulée »' });
  await comment.getByLabel('Commentaire pour « Annuler »').fill('Bannière remplacée par la nouvelle charte.');
  await comment.getByRole('button', { name: 'Confirmer' }).click();
  await expect.poll(() => stateOf(page, t3.id)).toBe('annulee');

  // (c) Clavier : Alt + ↑ ne fait que réordonner (l'ordre change, le statut non) ; Alt + → fait le passage, le focus est rendu à la carte,
  // l'annonce est faite.
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-2', 'T-4']);
  await page.locator('.kanban-card[data-item-ref="T-4"] .kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => cardsIn(page, 'À faire')).toEqual(['T-4', 'T-2']);
  expect(await stateOf(page, t4.id)).toBe('a_faire');
  await page.locator('.kanban-card[data-item-ref="T-2"] .kanban-card-open').focus();
  // kanban-focus (CH-363) : le focus choisi reste sur T-2 (le focus en attente de T-4 est abandonné), et la touche part de T-2, pas de T-4.
  await expect(page.locator('.kanban-card[data-item-ref="T-2"] .kanban-card-open')).toBeFocused();
  await page.keyboard.press('Alt+ArrowRight');
  // Une seule attente sur les deux cartes : si la touche partait de T-4, le message le dirait (« en_cours » pour T-4).
  await expect.poll(async () => [await stateOf(page, t2.id), await stateOf(page, t4.id)]).toEqual(['en_cours', 'a_faire']);
  await expect(live(page)).toHaveText(/T-2 passe à « En cours »/);
  await expect(page.locator('.kanban-card[data-item-ref="T-2"] .kanban-card-open')).toBeFocused();
  // Refus au clavier (« Terminée » → « Annulée » n'est pas prévu) : la carte reste et garde le focus ; « Fermer » rend le focus à la carte.
  await page.locator('.kanban-card[data-item-ref="T-1"] .kanban-card-open').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(refusal(page)).toContainText('T-1 ne peut pas passer de « Terminée » à « Annulée »');
  await expect(page.locator('.kanban-card[data-item-ref="T-1"] .kanban-card-open')).toBeFocused();
  expect(await stateOf(page, t1.id)).toBe('terminee');
  await page.waitForTimeout(3000); // au-delà du focus en attente du geste au clavier (2,5 s) : c'est « Fermer » qui rend le focus
  await refusal(page).getByRole('button', { name: 'Fermer' }).click();
  await expect(refusal(page)).toBeHidden();
  await expect(page.locator('.kanban-card[data-item-ref="T-1"] .kanban-card-open')).toBeFocused();
  // Un nouveau refus, puis le rangement réussi d'une autre carte : le panneau du refus est retiré.
  await page.keyboard.press('Alt+ArrowRight');
  await expect(refusal(page)).toBeVisible();

  // (d) Colonne libre : le statut ne change pas, la carte y reste rangée.
  await api(page, 'board.createColumn', { projectId, viewKey: VIEW, label: 'Revue', rank: 'zz' });
  await expect.poll(() => page.locator('.kanban-col[aria-label="Colonne Revue"]').count()).toBe(1);
  await dragCardToColumn(page, 'T-2', { name: 'Revue' });
  await expect.poll(() => cardsIn(page, 'Revue')).toEqual(['T-2']);
  await expect(refusal(page)).toBeHidden();
  expect(await stateOf(page, t2.id)).toBe('en_cours');

  // (e) Statut changé dans la fiche : la carte change de colonne, sans aucune écriture `board.*`.
  const boardEvents = async () => (await historyActions(page, projectId)).filter((a) => a.startsWith('board.')).length;
  const nBoard = await boardEvents();
  await page.locator('.kanban-card[data-item-ref="T-4"] .kanban-card-open').click();
  await page.getByRole('complementary', { name: 'Statut et historique' }).getByRole('button', { name: 'Démarrer', exact: true }).click();
  await expect.poll(() => stateOf(page, t4.id)).toBe('en_cours');
  await page.keyboard.press('Escape');
  await expect.poll(() => cardsIn(page, 'En cours')).toEqual(['T-4']);
  expect(await boardEvents()).toBe(nBoard);

  // (h) Panne : version concurrente. La fenêtre de commentaire est ouverte, la fiche est modifiée entre-temps : refus, la carte reste.
  await dragCardToColumn(page, 'T-4', { name: 'Annulée' });
  const late = page.getByRole('dialog', { name: 'T-4 : passer à « Annulée »' });
  await expect(late).toBeVisible();
  const fresh = await api<{ rev: number }>(page, 'items.get', { id: t4.id });
  await api(page, 'items.update', { id: t4.id, rev: fresh.rev, title: 'Mise en ligne (date revue)' });
  await late.getByLabel('Commentaire pour « Annuler »').fill('Reportée.');
  const nBoardBeforeFailure = await boardEvents();
  await late.getByRole('button', { name: 'Confirmer' }).click();
  await expect(refusal(page)).toContainText('La carte reste dans « En cours ».');
  await expect(live(page)).toHaveText(/T-4 n’a pas changé de statut/);
  expect(await stateOf(page, t4.id)).toBe('en_cours');
  await page.waitForTimeout(500);
  expect(await boardEvents()).toBe(nBoardBeforeFailure); // après un refus, rien d'autre n'est appelé (aucun rangement)
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click().catch(() => undefined);
  await refusal(page).getByRole('button', { name: 'Fermer' }).click();

  // (f) Retour à « Non » : l'aperçu, puis un dépôt ne fait plus que ranger (D-66).
  await page.getByTestId('kanban-status-change').click();
  const choice = page.getByRole('dialog', { name: 'Déplacer une carte change-t-il son statut ?' });
  await choice.getByTestId('kanban-status-choice-no').check();
  await expect(choice).toContainText('Avec « Non »');
  await choice.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'non');
  // En « Non », T-4 (sans rangement) est revenue dans la colonne d'accueil « À faire » : l'aperçu l'avait dit.
  await expect.poll(() => cardsIn(page, 'À faire')).toContain('T-4');
  expect(await stateOf(page, t4.id)).toBe('en_cours');
  // T-1 (« Terminée ») glissée vers « En cours » : rangée seulement, son statut ne change pas, aucun refus.
  await dragCardToColumn(page, 'T-1', { name: 'En cours' });
  await expect.poll(() => cardsIn(page, 'En cours')).toContain('T-1');
  await expect(refusal(page)).toHaveCount(0);
  expect(await stateOf(page, t1.id)).toBe('terminee');
  const states = await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId });
  const historyBefore = await historyActions(page, projectId);

  // (g) Relance : le choix, les statuts et l'historique sont identiques ; aucun bandeau.
  ({ app, page } = await reopen(app, s, 'Refonte du site'));
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'non');
  await expect(question(page)).toBeHidden();
  expect((await api<{ ref: string; state: string }[]>(page, 'items.list', { projectId })).map((i) => [i.ref, i.state])).toEqual(states.map((i) => [i.ref, i.state]));
  expect(await historyActions(page, projectId)).toEqual(historyBefore);
  await app.close();
});

test('« Plus tard » n’écrit rien ; tableau sans statuts communs : ni question ni ligne ; espace d’équipe simulé : bandeau seulement pour qui règle le projet', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await createSpace(s, 'Équipe statuts');
  const def: MethodDefinition = methodeL36();
  await api(page, 'methods.importDefinition', { definition: def });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: def.key });
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'tache', title: 'Maquette' });
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'tache', title: 'Recette' });

  // « Plus tard » : masqué, rien d'écrit ; la question revient à la prochaine ouverture du projet.
  await openProject(page, 'Refonte du site');
  await question(page).getByRole('button', { name: 'Plus tard' }).click();
  await expect(question(page)).toBeHidden();
  expect(await historyActions(page, projet.id)).not.toContain('board.statusChoiceSet');
  expect((await api<{ statusChoice: unknown }>(page, 'board.get', { projectId: projet.id, viewKey: VIEW })).statusChoice).toBeNull();

  // (j) Tableau sans statuts communs (méthode « Tableau libre » d'essai) : ni question, ni ligne de choix ; le « Pourquoi ? » explique.
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Tableau libre' });
  const free = structuredClone(draft.definition);
  delete (free.objectTypes[0] as { workflow?: string }).workflow;
  free.workflows = [];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: free });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await api(page, 'projects.create', { name: 'Atelier libre', methodKey: 'essai.libre' });
  await openProject(page, 'Atelier libre', 'Kanban');
  await expect(page.locator('.kanban-mode')).toBeVisible();
  await expect(question(page)).toHaveCount(0);
  await expect(page.locator('.kanban-mode')).not.toHaveAttribute('data-status-follow', /.*/);
  await page.getByTestId('kanban-why').click();
  await expect(page.getByTestId('kanban-mode-why')).toContainText('ne fixe pas de statuts');
  // Retour au projet à statuts : « Plus tard » ne valait que jusqu'à cette nouvelle ouverture, la question revient.
  await openProject(page, 'Refonte du site');
  await expect(question(page)).toBeVisible();

  // (i) Espace d'équipe simulé (D-291 Q25 : en V1 sans comptes, l'accès limité n'est essayé que là).
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const role = (name: string, fromPreset: string) => api<{ id: string }>(page, 'access.createRole', { name, fromPreset });
  const observateur = await role('Observation', 'observateur');
  const contributeur = await role('Contribution', 'contributeur');
  const responsable = await role('Pilotage', 'responsable-projet');
  const account = async (name: string, roleId: string) => {
    const a = await api<{ id: string }>(page, 'access.createAccount', { name });
    await api(page, 'access.assign', { accountId: a.id, roleId, scope: { kind: 'workspace' } });
    return a;
  };
  const olga = await account('Olga', observateur.id);
  const marie = await account('Marie Martin', contributeur.id);
  const remi = await account('Rémi', responsable.id);
  const as = async (id: string, name: string) => {
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
    await openProject(page, 'Refonte du site');
    await expect(page.locator('.kanban-card')).toHaveCount(2);
  };
  await as(olga.id, 'Olga');
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'attente');
  await expect(question(page)).toHaveCount(0);
  await expect(page.getByTestId('kanban-status-change')).toHaveCount(0);
  await as(marie.id, 'Marie Martin');
  await expect(question(page)).toHaveCount(0);
  await expect(page.getByTestId('kanban-status-change')).toHaveCount(0);
  await as(remi.id, 'Rémi');
  await expect(question(page)).toBeVisible();
  await shot(page, 'l3-6-equipe-responsable-bandeau');
  await question(page).getByRole('button', { name: 'Oui, le statut suit la colonne' }).click();
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'oui');
  // Le Contributeur, en « Oui » : son dépôt passe par ses droits de statut (ceux de la fiche) ; ni bandeau ni « Changer… ».
  await as(marie.id, 'Marie Martin');
  await expect(page.locator('.kanban-mode')).toHaveAttribute('data-status-follow', 'oui');
  await expect(page.getByTestId('kanban-status-change')).toHaveCount(0);
  const t1 = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId: projet.id })).find((i) => i.ref === 'T-1')!;
  await dragCardToColumn(page, 'T-1', { name: 'En cours' });
  // Selon ses droits de statut (ceux de la fiche) : le passage est écrit, ou refusé avec la phrase et la carte reste.
  // Le profil Contributeur change le statut d'une tâche (même droit que dans la fiche) : une seule issue attendue, le passage écrit.
  await expect.poll(() => stateOf(page, t1.id)).toBe('en_cours');
  await expect(refusal(page)).toHaveCount(0);
  // L'Observatrice : son dépôt vers une colonne-statut est refusé par le service (aucun droit de statut) ; la carte reste, la phrase le dit.
  await as(olga.id, 'Olga');
  const t2 = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId: projet.id })).find((i) => i.ref === 'T-2')!;
  await dragCardToColumn(page, 'T-2', { name: 'En cours' });
  await expect(refusal(page)).toContainText('La carte reste dans « À faire ».');
  expect(await stateOf(page, t2.id)).toBe('a_faire');
  await app.close();
});
