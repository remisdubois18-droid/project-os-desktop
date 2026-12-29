/**
 * Mandat D-288, tranche CH-RD-M (décision D-294, suite de D-293 Q27) — type « Réserve » dans les méthodes fournies, parcours sur le
 * produit construit (données fictives) :
 * (a) espace neuf, projet « Méthode par phases » créé par l'assistant : jalon « Validé avec réserves » sur deux lignes, la fenêtre
 *     « Suivre ces réserves ? » s'ouvre d'office (sans Studio) ; RS-1 et RS-2 suivies, leurs actions au Kanban ; onglet Recette :
 *     le lien ; « Réserve » dans « Créer un autre type d'élément » ; RS-1 passée « Bloquante » : comptée dans les blocages du
 *     tableau de bord ;
 * (b) projet resté en `pret.etapes` 2.2.0 (donnée manquante : la 2.3.0 n'est pas encore dans l'espace) : l'avis dit que
 *     l'administrateur peut ajouter la version depuis « Méthodes prêtes à l'emploi… » ; ajout de `pret.etapes` 2.3.0 par ce geste,
 *     projet neuf, même geste : la fenêtre s'ouvre ;
 * (c) projet existant en `builtin.phases` 1.3.0 : l'avis nomme la 1.17.0 et le geste exact ; « Examiner le passage à la version 1.17.0 »,
 *     migration ; la décision suivante ouvre la fenêtre.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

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
type ItemLite = { id: string; ref: string; rev: number; state: string | null; typeKey: string; title: string };
type LinkLite = { fromId: string; toId: string; kind: string };

async function espace(page: Page, s: ReturnType<typeof sandbox>, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Claire Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

/** Décide « Validé avec réserves » par la fenêtre de décision (`bouton` : « Décider le jalon… » ou celui d'un point). */
async function decideWithReserves(page: Page, bouton: string, reserves: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: bouton }).click();
  await dialog.getByRole('radio', { name: 'Validé avec réserves' }).check();
  await dialog.getByRole('textbox', { name: 'Réserves' }).fill(reserves);
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
}

/** Fenêtre ouverte d'office : suit toutes les lignes proposées et la ferme. */
async function followAll(page: Page, n: number, refs: string): Promise<void> {
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await expect(follow).toBeVisible();
  await follow.getByRole('button', { name: `Suivre les ${n} réserves` }).click();
  await expect(follow.getByRole('status')).toContainText(`${n} réserves suivies : ${refs}`);
  await follow.getByRole('button', { name: 'Terminer' }).click();
  await expect(follow).toBeHidden();
}

/** Livrable du cadrage validé (prérequis du jalon de la méthode par phases). */
async function livrableValide(page: Page, projectId: string): Promise<void> {
  const l = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'livrable', title: 'Note d’objectifs' });
  await api(page, 'items.transition', { id: l.id, rev: l.rev, to: 'valide' });
}

test('(a)(c) méthode par phases : fenêtre d’office dans un projet neuf ; projet en 1.3.0 : avis, migration, puis fenêtre', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Reserves fournies');
  const dialog = page.getByRole('dialog');

  // (a) Projet neuf par l'assistant : la méthode par phases la plus récente (1.17.0) est prise d'office.
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Messagerie fictive');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Cadrage');
  const projects = await api<{ id: string; name: string; methodVersion: string }[]>(page, 'projects.list', {});
  const neuf = projects.find((p) => p.name === 'Messagerie fictive')!;
  expect(neuf.methodVersion).toBe('1.17.0');
  await livrableValide(page, neuf.id);

  // « Réserve » est un type d'élément du projet (menu « Autre élément… » du tableau de bord : D-434, « Étapes et jalons » ne crée rien).
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
  await expect(page.getByRole('menuitem', { name: 'Réserve', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await ongletProjet(page, 'Étapes et jalons');

  await decideWithReserves(page, 'Décider le jalon…', '- Budget à confirmer\n- Former les agents');
  await followAll(page, 2, 'RS-1, RS-2');
  await shot(page, 'mandat-ch-rd-m-phases');
  const items = await api<ItemLite[]>(page, 'items.list', { projectId: neuf.id });
  const reserves = items.filter((i) => i.typeKey === 'reserve');
  const actions = items.filter((i) => i.typeKey === 'action');
  expect(reserves.map((r) => [r.ref, r.title, r.state])).toEqual([
    ['RS-1', 'Budget à confirmer', 'ouverte'],
    ['RS-2', 'Former les agents', 'ouverte'],
  ]);
  expect(actions.map((a) => [a.title, a.state])).toEqual([
    ['Lever la réserve : Budget à confirmer', 'a_faire'],
    ['Lever la réserve : Former les agents', 'a_faire'],
  ]);
  const links = (await api<LinkLite[]>(page, 'links.list', { projectId: neuf.id })).filter((l) => l.kind === 'relates');
  expect(links.map((l) => [l.fromId, l.toId]).sort()).toEqual(actions.map((a, i) => [a.id, reserves[i]!.id]).sort());
  await expect(page.locator('.decision-history')).toContainText('Réserves suivies : RS-1 (ouverte), RS-2 (ouverte)');

  // Onglet Recette (rôle « réserves » seul : ni campagnes, ni matrice) : chaque réserve avec son action.
  await ongletProjet(page, 'Recette', { exact: true });
  const block = page.locator('[data-quality="onglet"] [data-quality="reserves-jalons"]');
  await expect(block).toContainText(`RS-1 (ouverte) — 1 action : ${actions[0]!.ref}`);
  await expect(block).toContainText(`RS-2 (ouverte) — 1 action : ${actions[1]!.ref}`);
  await shot(page, 'mandat-ch-rd-m-recette');

  // Kanban : les deux actions, dans la colonne des cartes nouvelles.
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-col').first().locator('.kanban-card', { hasText: 'Lever la réserve' })).toHaveCount(2);

  // Une réserve « Bloquante » compte dans les blocages du tableau de bord.
  await api(page, 'items.transition', { id: reserves[0]!.id, rev: reserves[0]!.rev, to: 'bloquante' });
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="blocages"]')).toContainText('RS-1');

  // (c) Projet existant resté en 1.3.0 (sans type réserve) : l'avis nomme la 1.17.0 et le geste exact.
  const ancien = await api<{ id: string; methodVersion: string }>(page, 'projects.create', { name: 'Paie fictive', methodKey: 'builtin.phases', methodVersion: '1.3.0' });
  expect(ancien.methodVersion).toBe('1.3.0');
  await livrableValide(page, ancien.id);
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Paie fictive' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  await decideWithReserves(page, 'Décider le jalon…', 'Former le support');
  const notice = page.locator('[data-reserve-follow="avis"]');
  await expect(notice).toContainText('La méthode de ce projet n’a pas de type de réserve suivie');
  await expect(notice).toContainText(
    'La version 1.17.0 de cette méthode a un type « Réserve » : changez de version depuis la rubrique « Fiche projet », section « Version de la méthode », bouton « Examiner le passage à la version 1.17.0 », pour suivre vos réserves.',
  );
  await expect(page.getByRole('dialog', { name: 'Suivre ces réserves ?' })).toHaveCount(0);
  await shot(page, 'mandat-ch-rd-m-avis');
  expect((await api<ItemLite[]>(page, 'items.list', { projectId: ancien.id })).filter((i) => i.typeKey === 'reserve')).toEqual([]);
  await notice.getByRole('button', { name: 'Fermer l’avis' }).click();

  // Le geste nommé : « Fiche projet », « Examiner le passage à la version 1.17.0 », migration.
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Examiner le passage à la version 1.17.0' }).click();
  await dialog.getByRole('button', { name: 'Passer à la version 1.17.0' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await api<{ project: { methodVersion: string } }>(page, 'projects.get', { id: ancien.id })).project.methodVersion).toBe('1.17.0');

  // Après la migration : la décision suivante ouvre la fenêtre d'office.
  await ongletProjet(page, 'Étapes et jalons');
  await decideWithReserves(page, 'Décider le jalon…', 'Vérifier les droits');
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await expect(follow).toBeVisible();
  await follow.getByRole('button', { name: 'Suivre la réserve', exact: true }).click();
  await expect(follow.getByRole('status')).toContainText('RS-1');
  await follow.getByRole('button', { name: 'Terminer' }).click();
  expect((await api<ItemLite[]>(page, 'items.list', { projectId: ancien.id })).filter((i) => i.typeKey === 'reserve').map((r) => r.title)).toEqual(['Vérifier les droits']);
  await app.close();
});

test('(b) méthode de la bibliothèque : avis « Méthodes prêtes à l’emploi… » sur la 2.2.0, ajout de la 2.3.0, fenêtre d’office', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Reserves bibliotheque');
  const dialog = page.getByRole('dialog');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const NOM = 'Étapes contrôlées (inspirée de PRINCE2® 7)';
  const POINT = 'Décider le point « Adaptation de la méthode décidée »…';

  // Ajout de la 2.2.0 seulement : un projet y reste ; la 2.3.0 n'est pas dans l'espace (donnée manquante).
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await dialog.getByRole('button', { name: `Ajouter à l’Espace de travail « ${NOM} » v2.2.0`, exact: true }).click();
  await expect(dialog).toBeHidden();
  const avant = await api<{ id: string }>(page, 'projects.create', { name: 'Recette fictive', methodKey: 'pret.etapes', methodVersion: '2.2.0', fields: { adaptation: 'Méthode adaptée (exemple)' } });
  await rubrique(nav, 'Projets');
  await page.locator('.project-card', { hasText: 'Recette fictive' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  await decideWithReserves(page, POINT, 'Former les agents');
  const notice = page.locator('[data-reserve-follow="avis"]');
  await expect(notice).toContainText('Une version plus récente de cette méthode est fournie avec Project OS : ajoutez-la depuis « Méthodes prêtes à l’emploi… ».');
  expect((await api<ItemLite[]>(page, 'items.list', { projectId: avant.id })).filter((i) => i.typeKey === 'reserve')).toEqual([]);

  // L'administrateur ajoute la 2.3.0 par « Méthodes prêtes à l’emploi… ».
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  await dialog.getByRole('button', { name: `Ajouter à l’Espace de travail « ${NOM} » v2.3.0`, exact: true }).click();
  await expect(dialog).toBeHidden();

  // Projet neuf en 2.3.0 : même geste, la fenêtre s'ouvre d'office.
  const neuf = await api<{ id: string }>(page, 'projects.create', { name: 'Paie fictive', methodKey: 'pret.etapes', methodVersion: '2.3.0', fields: { adaptation: 'Méthode adaptée (exemple)' } });
  await rubrique(nav, 'Projets');
  await page.locator('.project-card', { hasText: 'Paie fictive' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  await decideWithReserves(page, POINT, 'Former les agents ; Corriger le libellé');
  await followAll(page, 2, 'RS-1, RS-2');
  const items = await api<ItemLite[]>(page, 'items.list', { projectId: neuf.id });
  expect(items.filter((i) => i.typeKey === 'reserve').map((r) => [r.ref, r.state])).toEqual([
    ['RS-1', 'ouverte'],
    ['RS-2', 'ouverte'],
  ]);
  expect(items.filter((i) => i.typeKey === 'action' && i.title.startsWith('Lever la réserve'))).toHaveLength(2);
  await shot(page, 'mandat-ch-rd-m-bibliotheque');
  await app.close();
});
