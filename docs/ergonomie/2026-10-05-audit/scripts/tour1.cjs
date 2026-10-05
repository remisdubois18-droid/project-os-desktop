// Partie 1 : premier lancement, création d'un espace, premier projet, onglets du projet.
const { join } = require('node:path');
const { SBX, launch, shot, step, log } = require('./lib.cjs');

(async () => {
  const { app, page } = await launch([1280, 800]);
  const dialog = page.getByRole('dialog');

  await step('accueil', async () => {
    await page.getByRole('heading', { name: 'Créer un espace de travail' }).waitFor();
    await shot(page, '01-accueil-premier-lancement');
  });

  await step('accueil formulaire vide soumis', async () => {
    // Formulaire invalide : nom vidé puis bouton.
    const name = page.getByLabel('Nom de l’espace');
    await name.fill('');
    const btn = page.getByRole('button', { name: 'Créer l’espace' });
    log('bouton Créer l’espace désactivé ?', await btn.isDisabled());
    if (!(await btn.isDisabled())) await btn.click();
    await shot(page, '02-accueil-formulaire-vide');
  });

  await step('création espace', async () => {
    await page.getByLabel('Nom de l’espace').fill('Bureau Projets');
    await page.getByLabel('Dossier de l’espace').fill(join(SBX, 'workspaces', 'Bureau Projets'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await shot(page, '03-accueil-formulaire-rempli');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await page.locator('.sidebar-ws-name').waitFor();
    await shot(page, '04-espace-vide-projets');
  });

  await step('barre latérale texte', async () => {
    const items = await page.locator('.sidebar .nav-item').allInnerTexts();
    log('ENTREES_BARRE', items.length, items);
  });

  await step('assistant nouveau projet etape 1', async () => {
    await page.getByRole('button', { name: 'Nouveau projet' }).first().click();
    await dialog.waitFor();
    await shot(page, '05-nouveau-projet-choix-methode');
    const radios = await dialog.getByRole('radio').count();
    log('nb méthodes proposées', radios);
    await dialog.getByRole('radio', { name: /Méthode simple/ }).check();
    await shot(page, '06-nouveau-projet-methode-simple-choisie');
    await dialog.getByRole('radio', { name: /Méthode par phases/ }).check();
    await shot(page, '07-nouveau-projet-methode-phases-choisie');
    await dialog.getByRole('radio', { name: /Méthode simple/ }).check();
  });

  await step('assistant nouveau projet etape 2 + erreur', async () => {
    await dialog.getByRole('button', { name: 'Continuer' }).click();
    await shot(page, '08-nouveau-projet-informations');
    const create = dialog.getByRole('button', { name: 'Créer le projet' });
    log('Créer le projet désactivé sans nom ?', await create.isDisabled());
    if (!(await create.isDisabled())) {
      await create.click();
      await shot(page, '09-nouveau-projet-erreur-nom-vide');
    }
    await dialog.getByRole('button', { name: /Paramètres avancés/ }).click();
    await shot(page, '10-nouveau-projet-parametres-avances');
    await dialog.getByLabel('Nom du projet').fill('Refonte du site internet');
    await dialog.getByRole('button', { name: 'Créer le projet' }).click();
    await page.getByRole('heading', { level: 1, name: /Refonte du site internet/ }).waitFor();
    await shot(page, '11-projet-tableau-de-bord-vide');
  });

  await step('liste onglets', async () => {
    const tabs = await page.getByRole('tab').allInnerTexts();
    log('ONGLETS_PROJET', tabs.length, tabs);
    const labels = await page.locator('.tab-group-label').allInnerTexts();
    log('GROUPES_ONGLETS', labels);
  });

  await step('onglets projet un par un', async () => {
    const tabs = await page.getByRole('tab').allInnerTexts();
    let n = 12;
    for (const t of tabs) {
      if (t === 'Tableau de bord') continue;
      await page.getByRole('tab', { name: t, exact: true }).first().click();
      const slug = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await shot(page, `${String(n).padStart(2, '0')}-projet-onglet-${slug}`, { hideToasts: true });
      n++;
    }
    log('dernier numéro', n);
  });

  await step('création action formulaire', async () => {
    await page.getByRole('tab', { name: 'Actions', exact: true }).click();
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.waitFor();
    await shot(page, '30-formulaire-nouvelle-action');
    const create = dialog.getByRole('button', { name: 'Créer' });
    log('Créer action désactivé sans titre ?', await create.isDisabled());
    if (!(await create.isDisabled())) {
      await create.click();
      await shot(page, '31-formulaire-action-invalide');
    }
    await dialog.getByLabel('Titre').fill('Rédiger le cahier des charges');
    await dialog.getByLabel('Responsable', { exact: true }).fill('Alex Durand');
    await dialog.getByLabel('Échéance').fill('2026-09-20');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await shot(page, '32-action-creee-liste');
  });

  await step('menu autre type', async () => {
    await page.getByRole('button', { name: 'Créer un autre type d’élément' }).click();
    await shot(page, '33-menu-autre-type-element');
    await page.keyboard.press('Escape');
  });

  await step('fiche action ouverte', async () => {
    await page.locator('.view-list tr[data-item-ref="A-1"]').getByRole('button', { name: 'Rédiger le cahier des charges' }).click();
    await dialog.waitFor();
    await shot(page, '34-fiche-action-existante');
    await dialog.getByRole('button', { name: 'Annuler' }).click();
  });

  await app.close();
})().catch((e) => {
  log('FATAL', String(e));
  process.exit(1);
});
