/**
 * BAO-7, étape 1, résultat 5 (UC-15) — application construite : créer un point d'avancement depuis l'onglet « Points
 * d'avancement » (météo choisie par la personne), voir la météo au tableau de bord (symbole et mot), thème sombre lisible
 * (contraste AA de la météo relevé dans la page), et un compte en lecture seule : météo lue, aucun bouton d'écriture, aucun
 * refus (`access.denied`) inscrit au Journal par ces écrans. Relance D-267 (constat n1) : un compte sans le groupe des points
 * lit « Votre compte ne lit pas la météo de ce projet. », sans lien vers les points, sans refus `report.latest` au Journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { releveContraste } from './helpers/sm29-releves';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const THEME_KEY = 'projectos.ui.theme';
const chooseTheme = (page: Page, value: string) => page.evaluate(`localStorage.setItem('${THEME_KEY}', '${value}'); window.dispatchEvent(new StorageEvent('storage', { key: '${THEME_KEY}' }))`);
const card = (page: Page) => page.locator('[data-cockpit="meteo"]');

test('météo du projet : point créé à l’écran, météo au tableau de bord, thème sombre, compte en lecture seule', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Météo');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Meteo'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet suivi');
  await page.getByRole('button', { name: 'Créer le projet' }).click();

  // Tableau de bord : encart vide, lien vers les points.
  await expect(card(page)).toContainText('Aucun point d’avancement.');
  await card(page).getByRole('button', { name: 'Points d’avancement' }).click();
  const tab = page.getByTestId('reports-tab');
  await expect(tab).toBeVisible();
  await tab.getByRole('button', { name: 'Nouveau point' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  // Aucune météo proposée d'avance : la personne la choisit.
  for (const label of ['Bon', 'À surveiller', 'En difficulté']) await expect(form.getByRole('radio', { name: label })).not.toBeChecked();
  await form.getByRole('radio', { name: 'À surveiller' }).check();
  await form.getByLabel('Commentaire').fill('Livraison du lot 2 décalée');
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toBeHidden();
  await expect(tab.locator('.report-entry')).toHaveCount(1);
  await expect(tab.locator('.report-entry')).toContainText('À surveiller');
  await expect(tab.locator('.report-entry')).toContainText('Livraison du lot 2 décalée');

  // Modifier la météo.
  await tab.getByRole('button', { name: /Modifier la météo du point/ }).click();
  const edit = page.getByRole('form', { name: 'Enregistrer la météo' });
  await edit.getByRole('radio', { name: 'En difficulté' }).check();
  await edit.getByRole('button', { name: 'Enregistrer la météo' }).click();
  await expect(tab.locator('.report-entry')).toContainText('En difficulté');

  // Tableau de bord : symbole et mot, commentaire.
  await ongletProjet(page, 'Tableau de bord');
  await expect(card(page)).toContainText('⛈');
  await expect(card(page)).toContainText('En difficulté');
  await expect(card(page)).toContainText('Livraison du lot 2 décalée');

  // Thème sombre : la météo reste lisible (aucun texte de l'encart sous le seuil AA).
  await chooseTheme(page, 'sombre');
  await expect.poll(() => page.evaluate(`document.documentElement.getAttribute('data-theme')`)).toBe('dark');
  const releve = await releveContraste(page);
  const meteoSous = releve.pires.filter((p) => /En difficulté|⛈|Livraison|Météo du projet|Points d’avancement/.test(p.texte));
  expect(meteoSous, JSON.stringify(releve.pires)).toEqual([]);
  await chooseTheme(page, 'clair');

  // Compte en lecture seule : lit la météo et les points, aucun bouton d'écriture, aucun refus inscrit.
  const project = (await api<{ id: string; name: string }[]>(page, 'projects.list')).find((p) => p.name === 'Projet suivi')!;
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const ann = await api<{ id: string }>(page, 'access.createAccount', { name: 'Ann' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await api(page, 'access.assign', { accountId: ann.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
  const seq0 = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: ann.id });
  await expect(page.getByTestId('current-account')).toContainText('Ann');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Projet suivi' }).click();
  await expect(card(page)).toContainText('En difficulté');
  await card(page).getByRole('button', { name: 'Points d’avancement' }).click();
  await expect(page.getByTestId('reports-tab').locator('.report-entry')).toContainText('En difficulté');
  await expect(page.getByTestId('reports-tab').getByRole('button', { name: 'Nouveau point' })).toHaveCount(0);
  await expect(page.getByTestId('reports-tab').getByRole('button', { name: /Modifier la météo/ })).toHaveCount(0);
  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await api<{ seq: number; action: string; data: { capability?: string } }[]>(page, 'history.list', { limit: 200 });
  const denied = after.filter((e) => e.seq > seq0 && e.action === 'access.denied').map((e) => e.data?.capability);
  expect(denied).toEqual([]);

  // Relance D-267, constat n1 : compte en équipe sans le groupe des points (`report.latest` est du groupe `projects` ; ce
  // compte lit le projet par la seule capacité `projects.get`, et les éléments). L'encart dit « non lu », jamais « aucun
  // point » (le projet en a un), sans lien vers les points, et aucun refus `report.latest` n'est inscrit au Journal.
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const sansMeteo = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Sans météo',
    permissions: [
      { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: bob.id, roleId: sansMeteo.id, scope: { kind: 'project', projectId: project.id } });
  const seq1 = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  await api(page, 'access.selectAccount', { accountId: bob.id });
  await expect(page.getByTestId('current-account')).toContainText('Bob');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Projet suivi' }).click();
  await expect(card(page)).toContainText('Votre compte ne lit pas la météo de ce projet.');
  await expect(card(page)).not.toContainText('Aucun point d’avancement.');
  await expect(card(page)).not.toContainText('En difficulté');
  await expect(card(page).getByRole('button', { name: 'Points d’avancement' })).toHaveCount(0);
  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after1 = await api<{ seq: number; action: string; data: { capability?: string } }[]>(page, 'history.list', { limit: 200 });
  const denied1 = after1.filter((e) => e.seq > seq1 && e.action === 'access.denied').map((e) => e.data?.capability);
  expect(denied1).not.toContain('report.latest');
  expect(erreurs).toEqual([]);
  await app.close();
});
