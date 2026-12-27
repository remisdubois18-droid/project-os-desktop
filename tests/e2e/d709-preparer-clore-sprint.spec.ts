/**
 * D-708 à D-710 (UC-16), sur le produit construit : avec la méthode Scrum fournie, sans passer par le Studio, la personne range le carnet dans un
 * sprint (bouton, plusieurs à la fois, glisser), corrige des points, démarre le sprint, le clôt en reportant ce qui reste dans un sprint créé au
 * même moment, puis annule. Le sprint d'un élément se change aussi dans la liste et en lot. Dates fixes : aucun essai ne dépend du jour.
 */
import { expect, test } from '@playwright/test';
import { iterationsCourtes_2_5_0 } from '../../src/core/methods/library/iterations-courtes-2.5.0';
import { sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { tousLesProjets } from './helpers/projets-filtre';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; title: string; rev: number; state: string; fields: Record<string, unknown> };

test('préparer un sprint, le démarrer, le clore avec report, annuler ; sprint changé dans la liste et en lot', async () => {
  test.setTimeout(300_000);
  const { app, page } = await setupFree(sandbox(), 'Point de départ', 0, false, /Méthode simple/, 'action');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await api(page, 'methods.importDefinition', { definition: iterationsCourtes_2_5_0 });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', methodKey: 'pret.iterations_courtes' });
  const make = (typeKey: string, title: string, fields: Record<string, unknown>) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const get = (i: { id: string }) => api<ItemLite>(page, 'items.get', { id: i.id });
  const sprintOf = async (i: ItemLite) => (await get(i)).fields.sprint ?? null;
  const walk = async (i: ItemLite, ...states: string[]) => {
    for (const to of states) await api(page, 'items.transition', { id: i.id, rev: (await get(i)).rev, to });
  };
  const crit = { criteres_acceptation: 'Vérifié par une autre personne' };
  const s1 = await make('sprint', 'Sprint 1', { debut: '2031-01-06', fin: '2031-01-17', objectif_sprint: 'Ouvrir un compte', bilan: 'Montré' });
  const s2 = await make('sprint', 'Sprint 2', { debut: '2031-01-20', fin: '2031-01-31' });
  const fait = await make('histoire', 'Page d’accueil', { ...crit, estimation: 8, sprint: s1.id, valeur: 'haute' });
  const a = await make('histoire', 'Créer un compte', { ...crit, estimation: 5 });
  const b = await make('histoire', 'Retrouver son mot de passe', { ...crit, estimation: 3 });
  const c = await make('histoire', 'Modifier son adresse', { ...crit, estimation: 2 });
  const d = await make('histoire', 'Choisir la langue', crit);
  await walk(fait, 'prete', 'en_cours', 'terminee');
  await walk(s1, 'en_cours', 'termine');

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Nouveau site' }).click();
  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  const tab = page.locator('[data-agile="onglet"]');
  await tab.getByRole('button', { name: 'Préparer un sprint' }).click();
  const left = page.locator('[data-agile="plan-carnet"]');
  const right = page.locator('[data-agile="plan-sprint"]');
  const load = page.locator('[data-agile="plan-charge"]');
  const line = (zone: typeof left, i: ItemLite) => zone.locator(`[data-plan-ref="${i.ref}"]`);
  await expect(page.getByLabel('Sprint à préparer')).toHaveValue(s2.id);
  await expect(load).toContainText('D’habitude, un sprint en finit 8 points');

  // Un bouton, au clavier : le curseur passe à la ligne suivante.
  await left.getByRole('button', { name: `Ajouter ${a.ref} au sprint` }).focus();
  await page.keyboard.press('Enter');
  await expect(line(right, a)).toBeVisible();
  await expect.poll(() => sprintOf(a)).toBe(s2.id);
  await expect(line(left, b).locator('[data-plan-move]')).toBeFocused();
  await expect(load).toContainText('Il reste de la place pour 3 points');
  // Plusieurs à la fois, puis « Annuler ».
  await left.getByRole('checkbox', { name: `Choisir ${b.ref}` }).check();
  await left.getByRole('checkbox', { name: `Choisir ${c.ref}` }).check();
  await left.getByRole('button', { name: 'Ajouter au sprint (2)' }).click();
  await expect(load).toContainText('10 points');
  await expect(load).toContainText('Celui-ci en a 2 points de plus');
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
  await expect.poll(async () => [await sprintOf(b), await sprintOf(c)]).toEqual([null, null]);
  // Glisser d'une liste à l'autre, dans les deux sens.
  await line(left, b).dragTo(right);
  await expect.poll(() => sprintOf(b)).toBe(s2.id);
  await expect(line(right, b)).toBeVisible();
  await line(right, b).dragTo(left);
  await expect.poll(() => sprintOf(b)).toBeNull();
  await line(left, b).dragTo(right);
  await expect(line(right, b)).toBeVisible();
  // Points corrigés sur place.
  await line(left, d).getByRole('button', { name: /sans points\. Modifier$/ }).click();
  await line(left, d).locator('input[type="number"]').fill('1');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await get(d)).fields.estimation).toBe(1);
  // Recherche.
  await left.getByLabel('Rechercher').fill('langue');
  await expect(left.locator('[data-plan-item]')).toHaveCount(1);
  await left.getByLabel('Rechercher').fill('');
  await shot(page, 'd709-preparer-clair');
  await lisibleClairEtSombre(page, 'Préparer un sprint');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
  await shot(page, 'd709-preparer-sombre');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);

  // Démarrer : l'objectif manque, la méthode le demande.
  await right.getByRole('button', { name: 'Démarrer ce sprint' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Objectif du sprint/).fill('Gérer son compte');
  await dialog.getByRole('button').last().click();
  await expect.poll(async () => (await get(s2)).state).toBe('en_cours');
  await walk(a, 'prete', 'en_cours', 'terminee');

  // Clore, en reportant dans un sprint créé au même moment.
  await page.getByRole('button', { name: 'Revenir au suivi' }).click();
  const row = tab.locator(`tr[data-sprint="${s2.ref}"]`);
  await expect(row.locator('[data-total="engage"]')).toHaveText('8 points');
  await row.getByRole('button', { name: /^Clore/ }).click();
  await expect(dialog.locator('[data-agile="cloture-bilan"]')).toHaveText('1 élément fini (5 points), 1 non fini (3 points).');
  await expect(dialog.getByRole('button', { name: 'Clore le sprint' })).toBeDisabled();
  await dialog.getByRole('radio', { name: 'Dans un nouveau sprint' }).check();
  await expect(dialog.getByLabel(/Nom du sprint/)).toHaveValue('Sprint 3');
  await expect(dialog.locator('input[type="date"]').first()).toHaveValue('2031-02-03');
  await dialog.getByLabel(/Bilan de la revue/).fill('Création de compte montrée');
  await shot(page, 'd710-clore-clair');
  await lisibleClairEtSombre(page, 'Clore un sprint');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
  await shot(page, 'd710-clore-sombre');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
  await dialog.getByRole('button', { name: 'Clore le sprint' }).click();
  await expect(page.getByText('« Sprint 2 » est clos. 1 élément non fini reporté dans « Sprint 3 ».')).toBeVisible();
  // Le sprint clos garde ce qu'il s'était engagé à faire.
  await expect(row.locator('[data-total="engage"]')).toHaveText('8 points');
  await expect(row.locator('[data-total="fait"]')).toHaveText('5 points');
  await tab.getByText(`Éléments de ${s2.ref} · Sprint 2`).click();
  await expect(tab.getByText('non fini à la clôture, parti du sprint')).toBeVisible();
  await shot(page, 'd710-suivi');
  // « Annuler » rouvre le sprint, remet l'élément et retire le sprint créé.
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
  await expect.poll(async () => [(await get(s2)).state, await sprintOf(b)]).toEqual(['en_cours', s2.id]);
  await expect(tab.locator('tr[data-sprint]')).toHaveCount(2);

  // La liste : le sprint se choisit dans sa case, puis en lot.
  await ongletProjet(page, 'Carnet de produit', { exact: true });
  const item = (i: ItemLite) => page.locator(`.view-list tr[data-item-ref="${i.ref}"]`);
  await item(c).locator('[data-cell$=" sprint"]').click();
  await item(c).locator('select').selectOption(s2.id);
  await expect.poll(() => sprintOf(c)).toBe(s2.id);
  await expect(item(c)).toContainText('Sprint 2');

  // Un sprint terminé montre ses restes à gauche, mais ne reçoit plus rien.
  const rest = await make('histoire', 'Oubliée au sprint 1', { ...crit, sprint: s1.id });
  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  await tab.getByRole('button', { name: 'Préparer un sprint' }).click();
  await left.getByLabel('Éléments montrés').selectOption(s1.id);
  await expect(line(left, rest)).toBeVisible();
  await line(right, c).dragTo(line(left, rest));
  await line(left, rest).getByRole('button', { name: `Ajouter ${rest.ref} au sprint` }).click();
  await expect.poll(() => sprintOf(rest)).toBe(s2.id);
  expect(await sprintOf(c)).toBe(s2.id);

  expect(erreurs).toEqual([]);
  await app.close();
});
