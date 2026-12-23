/**
 * SM-14 — points de validation dans l'application assemblée (Electron réel ; UC-20, UC-09, UC-42 ; critères (1), (4), (5), (7)).
 * Parcours : méthode copiée par le pont d'API ; à l'écran, deux points sur la première étape (un « Pour information », un
 * « Obligatoire »), une couleur choisie dont le NOM est lu à l'écran ; enregistrement (la méthode passe au format 2 en silence) ;
 * publication ; projet créé sur la version ; à l'écran, le point d'information se décide sans rien arrêter, le passage de l'étape
 * reste refusé tant que le point obligatoire n'est pas décidé, puis l'étape est passée ; après relance, états gardés.
 * Clavier : les gestes du panneau se font au clavier. 1024×640 et 1366×768 : aucun défilement horizontal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

type Json = Record<string, any>;

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

test('points de validation : deux niveaux à l’écran, couleur nommée, passage de l’étape, états gardés après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Points');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Points'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Points');

  // Méthode copiée de « Projet par phases » (enregistrée au format 2) : aucun point, aucune couleur.
  const key = 'user.methode_points';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode à points' });
  const cree = await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  expect(cree.definition.formatVersion).toBe(2); // STU-05 : tout brouillon est au format 2

  await rubrique(page, 'Méthodes');
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à points v1\.0\.0/ })).toBeVisible();

  // Panneau de l'étape « Cadrage » : deux points, chacun son niveau.
  await frise(page).getByRole('button', { name: /^1\. Cadrage/ }).click();
  const panneau = page.getByRole('region', { name: 'Étape Cadrage' });
  const ajouter = panneau.getByRole('button', { name: 'Ajouter un point de validation' });
  await ajouter.focus();
  await page.keyboard.press('Enter');
  await ajouter.focus();
  await page.keyboard.press('Enter');
  await panneau.getByLabel('Libellé (point de validation 1)').fill('Point d’information');
  await panneau.getByLabel('Libellé (point de validation 2)').fill('Revue obligatoire');
  const niveau1 = panneau.getByLabel('Niveau du point « Point d’information »');
  await niveau1.selectOption({ label: 'Pour information' });
  await expect(panneau.getByLabel('Niveau du point « Revue obligatoire »')).toHaveValue('required');
  // L'exception justifiée n'est proposée que pour un point obligatoire.
  await expect(panneau.getByLabel(/Exception justifiée permise \(point de validation 1\)/)).toHaveCount(0);
  await expect(panneau.getByLabel(/Exception justifiée permise \(point de validation 2\)/)).toHaveCount(1);
  // Couleur : une liste dont l'option choisie porte son nom écrit.
  const couleur = panneau.getByLabel('Couleur de l’étape');
  await couleur.selectOption({ label: 'Bleu' });
  await expect(couleur.locator('option:checked')).toHaveText('Bleu');
  await expect(panneau.locator('.studio-swatch')).toBeVisible();
  // Jamais « bloquant » comme niveau d'un point.
  expect(await panneau.innerText()).not.toMatch(/bloquant/i);
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1024, height: 640 });
  await sansDefilementHorizontal(page);
  await page.setViewportSize({ width: 1366, height: 768 });

  // Enregistrement : la méthode passe au format 2 en silence ; points, niveaux et couleur sont là.
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.formatVersion).toBe(2);
  expect(enregistre.phases[0].color).toMatch(/^#[0-9a-f]{6}$/);
  expect(enregistre.phases[0].points.map((p: Json) => [p.label, p.level])).toEqual([['Point d’information', 'info'], ['Revue obligatoire', 'required']]);
  expect(enregistre.phases[0].points.every((p: Json) => /^pt_/.test(p.id))).toBe(true);
  const visible = await page.locator('body').innerText();
  for (const p of enregistre.phases[0].points) expect(visible).not.toContain(p.id);
  expect(visible).not.toMatch(/formatVersion|\bpt_[a-z0-9]{6}/);

  // Publication, puis projet créé sur la version.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(dialog).toBeHidden();
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode à points/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à points');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');

  // Le point d'information se décide sans rien arrêter ; le passage reste refusé tant que le point obligatoire manque.
  const liste = page.getByRole('list', { name: 'Points de validation de l’étape' });
  await expect(liste.locator(':scope > li')).toHaveCount(2);
  await expect(liste.locator(':scope > li').nth(0)).toContainText('Pour information');
  await expect(liste.locator(':scope > li').nth(1)).toContainText('Obligatoire');
  await expect(liste.locator(':scope > li').nth(1)).toContainText('Non décidé');
  await page.getByRole('button', { name: 'Décider le point « Point d’information »…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(liste.locator(':scope > li').nth(0)).toContainText('Validé');
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Cadrage');
  await expect(page.locator('[data-phases="missing-points"]')).toContainText('« Revue obligatoire »');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Passage par exception justifiée' })).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Point obligatoire décidé, puis passage de l'étape (prérequis de la sortie : exception justifiée motivée).
  await page.getByRole('button', { name: 'Décider le point « Revue obligatoire »…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(liste.locator(':scope > li').nth(1)).toContainText('Validé');
  await expect(page.locator('[data-phases="missing-points"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Passage par exception justifiée' }).check();
  await dialog.getByLabel('Motif de l’exception justifiée').fill('Livrables à compléter');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Réalisation');
  await expect(page.locator('.decision-history')).toContainText('Point d’information');
  await expect(page.locator('.decision-history')).toContainText('Revue obligatoire');
  await app.close();

  // Après relance : décisions gardées.
  ({ app, page } = await launch(s));
  const projet = ((await api<Json[]>(page, 'projects.list')) as Json[]).find((p) => p.name === 'Projet à points')!;
  const o = await api(page, 'phases.overview', { projectId: projet.id });
  expect(o.current).toBe('realisation');
  expect(o.decisions.map((d: Json) => d.pointKey ?? null).sort()).toEqual([null, enregistre.phases[0].points[0].id, enregistre.phases[0].points[1].id].sort());
  expect(erreurs).toEqual([]);
  await app.close();
});
