/**
 * Relecture d'ensemble de la version 2, Portefeuille, dans l'application construite : aucune saisie perdue par Échap ni par la
 * fermeture de l'application, une demande changée ailleurs n'est pas écrasée, un rapport nomme le projet clôturé qu'il vise, un cadre
 * ne se retire pas sans question, un arbitrage sans date le dit sous son champ. Programme, objectif et champs enregistrés en les quittant :
 * mêmes règles, au clavier comme à la souris.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, reglerRappels, sandbox } from './app';
import { gesteEncart } from './helpers/encarts';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

async function start() {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');
  return { s, app, page };
}
const question = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

test('demande : Échap demande avant de jeter la saisie ; un changement fait ailleurs reste', async () => {
  const { app, page } = await start();
  const demande = await invoke<{ id: string; rev: number }>(page, 'portfolio.createRequest', { title: 'Archivage', cost: 4000, need: 'Trop de papier' });
  await rubrique(page, 'Demandes');
  await page.getByRole('button', { name: 'Archivage' }).first().click();
  const fiche = page.getByRole('dialog', { name: /^Demande DEM-001/ });

  // Justification commencée : Échap ne la jette pas.
  await fiche.getByLabel('Justification').fill('Accord du comité');
  await page.keyboard.press('Escape');
  await question(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(fiche.getByLabel('Justification')).toHaveValue('Accord du comité');

  await fiche.getByRole('button', { name: 'Modifier', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Modifier la demande DEM-001' });
  await form.getByLabel('Besoin exprimé').fill('Libérer deux salles');
  await page.keyboard.press('Escape');
  await question(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(form.getByLabel('Besoin exprimé')).toHaveValue('Libérer deux salles');

  // Changé ailleurs pendant la saisie : le coût reste, le besoin se confirme.
  await invoke(page, 'portfolio.updateRequest', { id: demande.id, rev: demande.rev, cost: 9000, need: 'Une autre version' });
  await form.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(form.locator('[data-conflit-saisie]')).toContainText('Besoin exprimé (« Une autre version » maintenant). Enregistrez de nouveau');
  await form.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(form).toBeHidden();
  const { requests } = await invoke<{ requests: { cost: number; need: string }[] }>(page, 'portfolio.requests', undefined);
  expect(requests.map((r) => [r.cost, r.need])).toEqual([[9000, 'Libérer deux salles']]);
  await app.close();
});

test('choix selon le budget et rapports : fermer pendant la saisie n’en perd rien ; cadre retiré après question ; projet clôturé nommé', async () => {
  const { s, app: first, page: p1 } = await start();
  let [app, page] = [first, p1];
  const projet = await invoke<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  await invoke(page, 'projects.create', { name: 'Téléphonie', methodKey: 'builtin.simple' });
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Choix selon le budget');
  await page.getByRole('button', { name: 'Créer un essai' }).click();
  await page.getByLabel('Budget', { exact: true }).fill('120000');
  // Application quittée, le curseur encore dans le champ.
  await app.close();

  ({ app, page } = await launch(s));
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Choix selon le budget');
  await expect(page.locator('#sel-budget')).toHaveValue(/^120.000/);
  // Croix de la fenêtre, pendant la saisie du nom : aucune question, le nom est gardé.
  await reglerRappels(page, { background: false });
  await page.getByLabel('Nom de l’essai').fill('Essai prudent');
  const closed = page.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await closed;
  await app.close().catch(() => undefined);
  ({ app, page } = await launch(s));
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Choix selon le budget');
  await expect(page.getByLabel('Nom de l’essai')).toHaveValue('Essai prudent');

  // Un nombre illisible n'est pas effacé sans question en changeant d'essai.
  await page.getByRole('button', { name: 'Copier dans un nouvel essai' }).click();
  await expect(page.getByRole('button', { name: 'Essai 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Budget', { exact: true }).fill('12abc');
  await page.getByRole('button', { name: 'Essai prudent', exact: true }).click();
  await question(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(page.locator('#sel-budget')).toHaveValue('12abc');
  await page.getByLabel('Budget', { exact: true }).fill('5000');
  await page.getByLabel('Budget', { exact: true }).press('Enter');

  // Arbitrage sans date : dit sous le champ, rien n'est envoyé.
  await page.getByRole('button', { name: 'Enregistrer la décision…' }).click();
  const arbitrage = page.getByRole('dialog', { name: 'Enregistrer un arbitrage' });
  await arbitrage.getByLabel('Décidé le').fill('');
  await expect(arbitrage.getByText('Une date est attendue.')).toBeVisible();
  await expect(arbitrage.getByRole('button', { name: 'Enregistrer l’arbitrage' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await question(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(arbitrage).toBeHidden();

  await rubrique(page, 'Rapports');
  await page.getByRole('button', { name: /^Santé des projets/ }).click();
  await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Portail' });
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await page.getByRole('button', { name: 'Garder ces filtres dans le rapport' }).click();
  await expect(page.locator('.report-kept')).toContainText('Ce rapport ne montre que : Portail.');
  await gesteEncart(page, 'Projets', 'Retirer');
  const retirer = page.getByRole('dialog', { name: 'Retirer cet encart ?' });
  await retirer.getByRole('button', { name: 'Garder l’encart' }).click();
  await expect(page.locator('[data-cadre]')).toHaveCount(7);
  await gesteEncart(page, 'Projets', 'Retirer');
  await retirer.getByRole('button', { name: 'Retirer', exact: true }).click();
  await expect(page.locator('[data-cadre]')).toHaveCount(6);
  await gesteEncart(page, 'Par programme', 'Régler…');
  const cadre = page.getByRole('dialog', { name: 'Régler l’encart' });
  await cadre.getByLabel('Titre').fill('Mes programmes');
  await page.keyboard.press('Escape');
  await question(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await page.getByRole('button', { name: 'Terminer' }).click();

  const { project } = await invoke<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
  await invoke(page, 'projects.close', { id: projet.id, rev: project.rev, kind: 'approved', comment: 'Fin.' });
  await rubrique(page, 'Demandes');
  await rubrique(page, 'Rapports');
  await expect(page.locator('.report-kept')).toContainText('Ce rapport ne montre que : Portail (clôturé).');
  await page.getByRole('button', { name: 'Compter aussi les projets clôturés' }).click();
  await expect(page.locator('.report-kept')).toHaveText(/Portail\.\s*$/);
  await app.close();
});

test('programme et objectif changés ailleurs ; champ quitté au clavier ; nombre illisible ; nom déjà pris ; Échap rend le curseur', async () => {
  const { app, page } = await start();
  const programme = await invoke<{ id: string; rev: number }>(page, 'portfolio.saveProgram', { name: 'Relation clients', description: 'Mieux répondre', envelope: 1000, currency: '€' });
  await invoke(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  await rubrique(page, 'Demandes');

  // Échap referme la fenêtre et rend le curseur au bouton qui l'a ouverte.
  const nouvelle = page.getByRole('button', { name: 'Nouvelle demande' }).first();
  await nouvelle.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByLabel('Intitulé')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(nouvelle).toBeFocused();

  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await page.locator('.program-card[data-programme="Relation clients"]').getByRole('button').first().click();
  const sheet = page.locator('.program-sheet');
  await sheet.getByRole('button', { name: 'Modifier', exact: true }).first().click();
  const form = page.locator('[role="dialog"]', { has: page.locator('#pg-name') });
  await form.getByLabel('Fin prévue').fill('2031-12-31');
  await form.getByLabel('But', { exact: true }).fill('Répondre en deux jours');
  await invoke(page, 'portfolio.saveProgram', { id: programme.id, rev: programme.rev, name: 'Relation clients', envelope: 2000, description: 'Autre but' });
  await form.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(form.locator('[data-conflit-saisie]')).toContainText('But (« Autre but » maintenant). Enregistrez de nouveau');
  await form.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(form).toBeHidden();
  const { programs } = await invoke<{ programs: { description: string; endsOn: string; envelope: number }[] }>(page, 'portfolio.programs', undefined);
  expect(programs.map((p) => [p.description, p.endsOn, p.envelope])).toEqual([['Répondre en deux jours', '2031-12-31', 2000]]);

  // Direction refusée (trop longue) : le texte reste, et quitter l'écran le demande.
  await vuePortefeuille(page, 'Projets à surveiller');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await page.getByText('Classer les projets', { exact: true }).click();
  const direction = page.getByLabel('Direction de Portail');
  await direction.fill('d'.repeat(130));
  await direction.press('Enter');
  await expect(direction).toHaveValue('d'.repeat(130));
  await page.getByTestId('portfolio-other-views').click();
  await page.getByRole('menuitem', { name: 'Projets à surveiller', exact: true }).click();
  await question(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await direction.fill('Support');

  // Une direction valable s'enregistre en changeant d'écran, sans question.
  await rubrique(page, 'Demandes');
  await expect(question(page)).toHaveCount(0);
  await expect.poll(async () => (await invoke<{ rows: { direction: string | null }[] }>(page, 'portfolio.overview', { today: '2031-03-10' })).rows.map((r) => r.direction)).toEqual(['Support']);

  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Choix selon le budget');
  await page.getByRole('button', { name: 'Créer un essai' }).click();
  const budget = page.getByLabel('Budget', { exact: true });
  await budget.fill('3000');
  await budget.press('Enter');
  const saved = async () => (await invoke<{ selections: { name: string; budget: number | null }[] }>(page, 'portfolio.selections', { today: '2031-03-10' })).selections.map((x) => [x.name, x.budget]);
  await expect.poll(saved).toEqual([['Essai 1', 3000]]);
  // « Quitter sans enregistrer » ne touche pas ce qui est enregistré.
  await budget.fill('12abc');
  await page.getByTestId('portfolio-other-views').click();
  await page.getByRole('menuitem', { name: 'Projets à surveiller', exact: true }).click();
  await question(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(page.locator('#portfolio-view-title')).toHaveText('Projets à surveiller');
  expect(await saved()).toEqual([['Essai 1', 3000]]);

  // Nom déjà pris : dit sous le champ, rien n'est enregistré.
  await vuePortefeuille(page, 'Choix selon le budget');
  await page.getByRole('button', { name: 'Copier dans un nouvel essai' }).click();
  await expect(page.getByRole('button', { name: 'Essai 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Nom de l’essai').fill('ESSAI 1');
  await page.getByLabel('Nom de l’essai').press('Enter');
  await expect(page.getByText('Un essai porte déjà le nom « ESSAI 1 ».')).toBeVisible();
  expect(await saved()).toEqual([['Essai 1', 3000], ['Essai 2', 3000]]);
  await page.getByLabel('Nom de l’essai').fill('Essai large');
  await page.getByLabel('Nom de l’essai').press('Enter');
  await expect.poll(saved).toEqual([['Essai 1', 3000], ['Essai large', 3000]]);
  // Le nom proposé évite aussi un nom qui ne diffère que par les majuscules.
  await page.getByLabel('Nom de l’essai').fill('essai 3');
  await page.getByLabel('Nom de l’essai').press('Enter');
  await expect.poll(saved).toEqual([['Essai 1', 3000], ['essai 3', 3000]]);
  await page.getByRole('button', { name: 'Copier dans un nouvel essai' }).click();
  await expect.poll(saved).toEqual([['Essai 1', 3000], ['essai 3', 3000], ['Essai 4', 3000]]);
  await app.close();
});
