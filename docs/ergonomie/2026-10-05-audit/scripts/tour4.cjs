// Partie 4 : projet avec méthode d'exemple complète (phases, documents, risques, budget, charge), Studio,
// messages d'erreur et confirmations, captures 1920×1080.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { UX, SBX, launch, resize, shot, step, log } = require('./lib.cjs');

(async () => {
  const { app, page } = await launch([1280, 800]);
  const dialog = page.getByRole('dialog');
  page.on('dialog', async (d) => {
    log('DIALOGUE_NATIF', d.type(), d.message());
    await d.dismiss();
  });
  await page.locator('.sidebar-ws-name').waitFor();

  await step('menu Échap', async () => {
    await page.locator('.sidebar .nav-sub', { hasText: 'Refonte du site internet' }).first().click();
    await page.getByRole('button', { name: 'Créer un autre type d’élément' }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    log('menu encore ouvert après Échap ?', await page.locator('.menu[role="menu"]').isVisible());
    await page.mouse.click(700, 600);
    await page.waitForTimeout(300);
    log('menu encore ouvert après clic ailleurs ?', await page.locator('.menu[role="menu"]').isVisible());
    if (await page.locator('.menu[role="menu"]').isVisible()) await page.getByRole('button', { name: 'Créer un autre type d’élément' }).click();
  });

  await step('import méthode exemple', async () => {
    const def = JSON.parse(readFileSync(join(UX, 'tmp/methode-exemple.json'), 'utf8'));
    await page.evaluate(async (definition) => {
      const r = await globalThis.projectOs.invoke('methods.importDefinition', { definition });
      if (!r.ok) throw new Error(r.error.message);
    }, def);
  });

  await step('projet exemple complet', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Projets' }).first().click();
    await page.getByRole('button', { name: 'Nouveau projet' }).first().click();
    await dialog.getByRole('radio', { name: /exemple complet/ }).check();
    await shot(page, '77-nouveau-projet-quatre-methodes');
    await dialog.getByRole('button', { name: 'Continuer' }).click();
    await dialog.getByLabel('Nom du projet').fill('Renouvellement du parc informatique');
    await dialog.getByRole('button', { name: 'Créer le projet' }).click();
    await page.getByRole('heading', { level: 1, name: /Renouvellement/ }).waitFor();
    await shot(page, '78-projet-complet-tableau-de-bord', { hideToasts: true });
    const tabs = await page.getByRole('tab').allInnerTexts();
    log('ONGLETS_PROJET_COMPLET', tabs.length, tabs);
    let n = 0;
    for (const t of tabs) {
      if (!['Phases', 'Documents', 'Risques', 'Budget', 'Charge', 'Livrables', 'Changements', 'Jalons'].includes(t)) continue;
      await page.getByRole('tab', { name: t, exact: true }).first().click();
      const slug = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      await shot(page, `79${String.fromCharCode(97 + n)}-projet-complet-onglet-${slug}`, { hideToasts: true });
      n++;
    }
  });

  await step('clôture projet confirmation', async () => {
    await page.getByRole('tab', { name: 'Fiche projet', exact: true }).click();
    const b = page.getByRole('button', { name: /Clôturer le projet/ });
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await page.waitForTimeout(400);
    await shot(page, '80-confirmation-cloture-projet', { hideToasts: true });
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: /Annuler|Fermer/ }).first().click();
  });

  await step('studio consulter', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Méthodes' }).first().click();
    await page.getByRole('row', { name: /Méthode simple/ }).first().getByRole('button', { name: 'Consulter' }).click();
    await page.waitForTimeout(600);
    await shot(page, '81-studio-consulter-methode', { hideToasts: true });
  });

  await step('studio nouvelle méthode', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Méthodes' }).first().click();
    await page.getByRole('button', { name: 'Nouvelle méthode' }).click();
    await page.waitForTimeout(500);
    await shot(page, '82-studio-nouvelle-methode', { hideToasts: true });
    if (await dialog.isVisible()) {
      const btns = await dialog.getByRole('button').allInnerTexts();
      log('boutons nouvelle méthode', btns);
      const create = dialog.getByRole('button', { name: /Créer/ });
      if (await create.count()) {
        const inputs = dialog.locator('input[type="text"], input:not([type])');
        const k = await inputs.count();
        log('champs nouvelle méthode', k);
        if (k >= 1) await inputs.nth(0).fill('Méthode DSI');
        if (k >= 2) await inputs.nth(1).fill('dsi.methode');
        if (!(await create.first().isDisabled())) {
          await create.first().click();
          await page.waitForTimeout(800);
          await shot(page, '83-studio-brouillon-editeur', { hideToasts: true });
          const tabs = await page.getByRole('tab').allInnerTexts();
          log('ONGLETS_STUDIO', tabs);
        }
      }
    }
  });

  await step('1920 captures', async () => {
    await resize(app, page, [1920, 1080]);
    await page.locator('.sidebar .nav-sub', { hasText: 'Déploiement de la téléphonie IP' }).first().click();
    await page.waitForTimeout(500);
    await shot(page, '90-1920-tableau-de-bord', { hideToasts: true });
    await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
    await page.locator('.meetings-row[data-item-ref="R-1"], .meetings-meeting').first().waitFor();
    await shot(page, '91-1920-reunion', { hideToasts: true });
    await page.locator('.sidebar .nav-item', { hasText: 'Portefeuille' }).first().click();
    await page.waitForTimeout(600);
    await shot(page, '92-1920-portefeuille', { hideToasts: true });
    await page.locator('.sidebar .nav-sub', { hasText: 'Renouvellement' }).first().click();
    await page.waitForTimeout(500);
    await shot(page, '93-1920-projet-complet', { hideToasts: true });
    await resize(app, page, [1280, 800]);
  });

  await step('portefeuille tableau 1280', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Portefeuille' }).first().click();
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      const c = document.querySelector('.content');
      const t = c.querySelector('table');
      if (t) c.scrollTop = t.getBoundingClientRect().top + c.scrollTop - 80;
    });
    await shot(page, '76-parcours-portefeuille-tableau-par-projet', { hideToasts: true });
  });

  await step('erreur ouverture espace', async () => {
    await page.getByRole('button', { name: 'Changer d’espace' }).click();
    await page.getByRole('heading', { name: 'Espaces récents' }).waitFor();
    await shot(page, '94-accueil-espaces-recents');
    await page.getByPlaceholder('Chemin d’un espace existant').fill(SBX);
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await page.waitForTimeout(500);
    await shot(page, '95-erreur-ouverture-dossier-invalide');
    await page.getByLabel('Nom de l’espace').fill('Essai');
    await page.getByLabel('Dossier de l’espace').fill(join(SBX, 'workspaces', 'Bureau Projets'));
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await page.waitForTimeout(600);
    await shot(page, '96-erreur-creation-dossier-non-vide');
  });

  await app.close();
})().catch((e) => {
  log('FATAL', String(e));
  process.exit(1);
});
