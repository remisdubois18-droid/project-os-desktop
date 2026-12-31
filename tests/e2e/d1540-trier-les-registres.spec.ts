/**
 * D-1540 à D-1542 (UC-16, UC-17, UC-18, UC-21), dans la vraie application : le budget, les risques, le registre des décisions, la vue d'ensemble et les
 * demandes se rangent par leurs titres ; le clic droit y ouvre un menu ; des lignes choisies par leurs cases changent ensemble et se reprennent
 * d'un « Annuler ».
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { vuePortefeuille } from './helpers/vues-portefeuille';
import { api, setupFree } from './helpers/t6-colonnes';

interface Lite {
  id: string;
  ref: string;
  fields: Record<string, unknown>;
}
const titre = (table: Locator, name: string) => table.locator('thead').getByRole('button', { name, exact: true });
const refs = (table: Locator) => table.locator('tbody tr[data-item-ref]').evaluateAll((l) => l.map((r) => r.getAttribute('data-item-ref')));
const entree = (page: Page, name: string) => page.getByRole('menu').getByRole('menuitem', { name, exact: true });

test('les registres se trient par leurs titres, et leurs lignes se changent sur place', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}, dans = projectId) => api<Lite>(page, 'items.create', { projectId: dans, typeKey, title, fields });
  const lire = (i: Lite) => api<Lite>(page, 'items.get', { id: i.id });
  const [autre] = [await api<{ id: string }>(page, 'projects.create', { name: 'Annexe', methodKey: 'builtin.simple', fields: {} })];
  page.setDefaultTimeout(8_000);
  const petit = await creer('ligne_budgetaire', 'Câbles', { montant_prevu: 200 });
  const vide = await creer('ligne_budgetaire', 'À chiffrer');
  const grand = await creer('ligne_budgetaire', 'Bornes', { montant_prevu: 9000 });

  await test.step('budget : un clic, un deuxième, un troisième', async () => {
    await ongletProjet(page, 'Budget', { exact: true });
    const table = page.getByRole('table', { name: 'Lignes du budget' });
    await expect(table).toBeVisible();
    const depart = await refs(table);
    const prevu = table.locator('thead th', { hasText: 'Montant prévu' });
    await prevu.getByRole('button').click();
    await expect(prevu).toHaveAttribute('aria-sort', 'descending');
    expect(await refs(table)).toEqual([grand.ref, petit.ref, vide.ref]);
    await prevu.getByRole('button').click();
    await expect(prevu).toHaveAttribute('aria-sort', 'ascending');
    expect(await refs(table)).toEqual([petit.ref, grand.ref, vide.ref]);
    await shot(page, 'd1540-budget-trie');
    await prevu.getByRole('button').click();
    await expect(prevu).toHaveAttribute('aria-sort', 'none');
    expect(await refs(table)).toEqual(depart);
  });

  await test.step('budget : le clic droit sur une ligne', async () => {
    const table = page.getByRole('table', { name: 'Lignes du budget' });
    await table.locator(`tr[data-item-ref="${petit.ref}"] td`).nth(3).click({ button: 'right' });
    await expect(page.getByRole('menu', { name: `Menu de ${petit.ref}` })).toBeVisible();
    await expect(entree(page, 'Copier le lien')).toBeVisible();
    await shot(page, 'd1541-budget-clic-droit');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  const r1 = await creer('risque', 'Panne du relais');
  const r2 = await creer('risque', 'Accès fermé');
  const r3 = await creer('risque', 'Vol de matériel', {}, autre!.id);

  await test.step('risques du projet : deux lignes choisies, un responsable, un seul « Annuler »', async () => {
    await ongletProjet(page, 'RAID', { exact: true });
    const table = page.getByRole('table', { name: 'Risques', exact: true });
    await expect(table).toBeVisible();
    await titre(table, 'Titre').click();
    expect(await refs(table)).toEqual([r2.ref, r1.ref]);
    await expect(page.locator('#raid-sort')).toHaveValue('column');
    await table.getByRole('checkbox', { name: 'Choisir toutes les lignes' }).check();
    await shot(page, 'd1542-risques-choisis');
    await lisibleClairEtSombre(page, 'risques choisis');
    await page.getByRole('button', { name: 'Changer le responsable…' }).click();
    const fenetre = page.getByRole('dialog');
    await pickPerson(fenetre.locator('#list-bulk-value'), 'Alix');
    await fenetre.getByRole('button', { name: 'Appliquer' }).click();
    await expect.poll(async () => [(await lire(r1)).fields, (await lire(r2)).fields].map((f) => Object.values(f).includes('Alix'))).toEqual([true, true]);
    await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
    await expect.poll(async () => [(await lire(r1)).fields, (await lire(r2)).fields].map((f) => Object.values(f).includes('Alix'))).toEqual([false, false]);
    await page.locator('#raid-sort').selectOption('ref');
    await expect(page.locator('#raid-sort')).toHaveValue('ref');
    await expect.poll(() => refs(table)).toEqual([r1.ref, r2.ref]);
  });

  await test.step('risques de tous les projets : les cases d’un autre projet attendent, le tri tient au retour d’une fiche', async () => {
    await rubrique(page, 'Risques et problèmes');
    const table = page.getByRole('table', { name: 'Risques et problèmes de tous les projets' });
    const ligne = (i: Lite) => table.locator(`tr[data-item-id="${i.id}"]`);
    await titre(table, 'Projet').click();
    await titre(table, 'Titre').click({ modifiers: ['Shift'] });
    await expect(table.locator('tbody tr .link-button')).toHaveText([/Vol de matériel/, /Accès fermé/, /Panne du relais/]);
    await ligne(r1).getByRole('checkbox').check();
    await expect(ligne(r3).getByRole('checkbox')).toBeDisabled();
    await expect(ligne(r2).getByRole('checkbox')).toBeEnabled();
    await shot(page, 'd1542-tous-les-risques');
    await ligne(r1).getByRole('checkbox').uncheck();
    // La dernière ligne montrée quitte la page : son geste se reprend encore par Ctrl + Z, l'annonce partie.
    await page.getByLabel('Rechercher', { exact: true }).fill('Vol');
    await ligne(r3).getByRole('checkbox').check();
    await page.getByTestId('list-bulk').getByRole('button', { name: 'Autres gestes' }).click();
    await entree(page, 'Mettre à la corbeille…').click();
    await page.getByRole('dialog').getByRole('button', { name: /corbeille/ }).click();
    await expect(page.getByText('Rien ne correspond à ces filtres.')).toBeVisible();
    await expect(page.locator('.toasts').getByRole('button', { name: 'Annuler' })).toHaveCount(0, { timeout: 25_000 });
    await page.locator('h1').click();
    await page.keyboard.press('Control+z');
    await expect(ligne(r3)).toBeVisible();
    await page.getByLabel('Rechercher', { exact: true }).fill('');
    await ligne(r3).click({ button: 'right' });
    await entree(page, 'Ouvrir la fiche').click();
    await expect(page.getByRole('dialog')).toContainText('Vol de matériel');
    await page.keyboard.press('Escape');
    await expect(table.locator('tbody tr .link-button').first()).toContainText('Vol de matériel');
    await expect(table.locator('thead th', { hasText: 'Projet' })).toHaveAttribute('aria-sort', 'ascending');
  });

  await test.step('registre des décisions : seules les décisions ont une case', async () => {
    await creer('decision', 'Garder le fournisseur');
    await creer('decision', 'Changer de local');
    await ouvrirProjet(page, 'Chantier');
    await ongletProjet(page, 'Registre des décisions', { exact: true });
    const table = page.getByRole('table', { name: 'Registre des décisions' });
    await titre(table, 'Décision').click();
    await expect(table.locator('[data-open]')).toHaveText([/Changer de local/, /Garder le fournisseur/]);
    await expect(table.locator('tbody .list-choose')).toHaveCount(2);
    await table.locator('tbody tr').first().click({ button: 'right' });
    await expect(entree(page, 'Mettre à la corbeille…')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  await test.step('vue d’ensemble : du nom au nom inverse, et le menu d’un projet', async () => {
    await rubrique(page, 'Vue d’ensemble');
    const table = page.locator('[data-portfolio="priorites"]');
    const noms = table.locator('tbody tr[data-synthese]');
    await titre(table, 'Projet').click();
    await expect(noms).toHaveCount(2);
    expect(await noms.evaluateAll((l) => l.map((r) => r.getAttribute('data-synthese')))).toEqual(['Annexe', 'Chantier']);
    await titre(table, 'Projet').click();
    await expect.poll(() => noms.evaluateAll((l) => l.map((r) => r.getAttribute('data-synthese')))).toEqual(['Chantier', 'Annexe']);
    await noms.first().click({ button: 'right' });
    await shot(page, 'd1541-vue-d-ensemble');
    await entree(page, 'Voir son budget').click();
    await expect(page.getByRole('table', { name: 'Lignes du budget' })).toBeVisible();
  });

  await test.step('demandes : par coût, puis en qualification d’un clic droit', async () => {
    await api(page, 'portfolio.createRequest', { title: 'Archivage', cost: 4000 });
    await api(page, 'portfolio.createRequest', { title: 'Portail', cost: 90000 });
    await rubrique(page, 'Demandes');
    const table = page.getByRole('table', { name: 'Demandes' });
    await titre(table, 'Coût prévu').click();
    await expect(table.locator('tbody th .link-button')).toHaveText(['Portail', 'Archivage']);
    await expect(page.locator('#demand-sort')).toHaveValue('column');
    await table.locator('tbody tr').first().click({ button: 'right' });
    await entree(page, 'Mettre en qualification').click();
    await expect(table.locator('tbody tr').first()).toContainText('En qualification');
    await shot(page, 'd1541-demandes');
  });
  await app.close();
});

test('personnes, mises en production, dépendances et priorités : mêmes titres, même clic droit', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  page.setDefaultTimeout(8_000);
  const { id: autre } = await api<{ id: string }>(page, 'projects.create', { name: 'Annexe', methodKey: 'builtin.simple', fields: {} });
  const creer = (projet: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<Lite>(page, 'items.create', { projectId: projet, typeKey, title, fields });
  const a = await creer(projectId, 'action', 'Poser');
  const b = await creer(projectId, 'action', 'Commander');
  const c = await creer(autre, 'action', 'Livrer');
  await api(page, 'links.create', { projectId, fromId: a.id, toId: b.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: b.id, toId: c.id, kind: 'depends_on' });

  await test.step('dépendances : le menu complet pour l’élément du projet, un menu court pour celui d’un autre', async () => {
    await ongletProjet(page, 'Dépendances');
    const table = page.locator('[data-portfolio="depend-de"]');
    await titre(table, 'Élément qui attend').click();
    await titre(table, 'Élément qui attend').click();
    await expect(table.locator('tbody tr').first()).toContainText('Commander');
    await table.getByText('Commander').first().click({ button: 'right' });
    await expect(entree(page, 'Changer le statut…')).toBeVisible();
    await page.keyboard.press('Escape');
    await table.getByText('Livrer').click({ button: 'right' });
    await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Ouvrir la fiche', 'Copier le lien', 'Ouvrir les dépendances de son projet']);
    await page.keyboard.press('Escape');
    await shot(page, 'd1541-dependances');
  });

  await test.step('priorités : par projet', async () => {
    await rubrique(page, 'Vue d’ensemble');
    await vuePortefeuille(page, 'Priorités');
    const table = page.locator('[data-priorities="tableau"]');
    const noms = () => table.locator('tbody tr').evaluateAll((l) => l.map((r) => r.getAttribute('data-priority-row')));
    await titre(table, 'Projet').click();
    await expect.poll(noms).toEqual(['Annexe', 'Chantier']);
    await titre(table, 'Projet').click();
    await expect.poll(noms).toEqual(['Chantier', 'Annexe']);
    await table.locator('tbody tr').first().click({ button: 'right' });
    await expect(entree(page, 'Ouvrir le projet')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  await test.step('mises en production : par projet', async () => {
    const jour = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await creer(projectId, 'mise_en_production', 'Ouverture', { debut: jour });
    await creer(autre, 'mise_en_production', 'Bascule', { debut: jour });
    await rubrique(page, 'Vue d’ensemble');
    await vuePortefeuille(page, 'Mises en production');
    const table = page.getByRole('table', { name: 'Mises en production à venir' });
    await titre(table, 'Mise en production').click();
    await expect(table.locator('tbody th .link-button')).toHaveText(['Bascule', 'Ouverture']);
    await table.locator('tbody tr').first().click({ button: 'right' });
    await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Ouvrir la fiche', 'Copier le lien', 'Ouvrir le projet']);
    await page.keyboard.press('Escape');
  });

  await test.step('personnes : par nom inverse, et « Renommer » d’un clic droit', async () => {
    await api(page, 'people.add', { name: 'Alix' });
    await api(page, 'people.add', { name: 'Zoé' });
    await rubrique(page, 'Liste des personnes');
    const table = page.getByRole('table', { name: 'Personnes' });
    await titre(table, 'Personne').click();
    await titre(table, 'Personne').click();
    const zoe = table.locator('tbody tr').first();
    await expect(zoe).toHaveAttribute('data-person', 'Zoé');
    await zoe.locator('td').nth(1).click({ button: 'right' });
    await shot(page, 'd1541-personnes');
    await entree(page, 'Renommer').click();
    await expect(page.getByLabel('Nouveau nom de Zoé')).toBeVisible();
  });
  await app.close();
});
