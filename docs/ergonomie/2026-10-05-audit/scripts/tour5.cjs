// Partie 5 : phases et jalons, Studio (retour par la barre latérale, nouvelle méthode), statut d'une réunion,
// transition refusée (message d'erreur dans un formulaire), focus clavier dans les onglets.
const { launch, shot, step, log } = require('./lib.cjs');

(async () => {
  const { app, page } = await launch([1280, 800]);
  const dialog = page.getByRole('dialog');
  page.on('dialog', async (d) => {
    log('DIALOGUE_NATIF', d.type(), d.message());
    await d.dismiss();
  });
  await page.waitForTimeout(1500);
  if (!(await page.locator('.sidebar-ws-name').count())) {
    await page.getByRole('button', { name: /Bureau Projets/ }).first().click();
  }
  await page.locator('.sidebar-ws-name').waitFor();

  await step('phases et jalons', async () => {
    await page.locator('.sidebar .nav-sub', { hasText: 'Renouvellement' }).first().click();
    await page.getByRole('tab', { name: 'Phases et jalons', exact: true }).click();
    await shot(page, '84-projet-complet-phases-et-jalons', { hideToasts: true });
    await page.getByRole('tab', { name: 'Références', exact: true }).click();
    await shot(page, '85-projet-complet-references', { hideToasts: true });
  });

  await step('studio piège navigation', async () => {
    await page.locator('.sidebar .nav-item', { hasText: 'Méthodes' }).first().click();
    await page.getByRole('row', { name: /Méthode vierge/ }).first().getByRole('button', { name: 'Consulter' }).click();
    await page.waitForTimeout(400);
    await page.locator('.sidebar .nav-item', { hasText: 'Méthodes' }).first().click();
    await page.waitForTimeout(400);
    const h1 = await page.locator('.content h1').first().innerText();
    log('Après clic sur « Méthodes » dans la barre latérale, titre affiché :', h1);
    await shot(page, '86-studio-clic-barre-laterale-reste-sur-la-fiche', { hideToasts: true });
    // Autre section puis retour.
    await page.locator('.sidebar .nav-item', { hasText: 'Journal' }).first().click();
    await page.locator('.sidebar .nav-item', { hasText: 'Méthodes' }).first().click();
    await page.waitForTimeout(400);
    log('Après Journal puis Méthodes, titre :', await page.locator('.content h1').first().innerText());
  });

  await step('studio nouvelle méthode', async () => {
    const back = page.getByRole('button', { name: 'Retour au catalogue' });
    if (await back.count()) await back.click();
    await page.getByRole('button', { name: 'Nouvelle méthode' }).click();
    await page.waitForTimeout(500);
    await shot(page, '87-studio-nouvelle-methode', { hideToasts: true });
    if (await dialog.isVisible()) {
      log('texte dialogue nouvelle méthode', (await dialog.innerText()).slice(0, 800));
      const inputs = dialog.locator('input[type="text"], input:not([type])');
      const k = await inputs.count();
      for (let i = 0; i < k; i++) {
        const v = await inputs.nth(i).inputValue();
        if (!v) await inputs.nth(i).fill(i === 0 ? 'Méthode DSI' : 'dsi.methode');
      }
      const create = dialog.getByRole('button', { name: /Créer/ }).first();
      if ((await create.count()) && !(await create.isDisabled())) {
        await create.click();
        await page.waitForTimeout(800);
        await shot(page, '88-studio-brouillon-editeur', { hideToasts: true });
        log('ONGLETS_STUDIO', await page.getByRole('tab').allInnerTexts());
        const t2 = page.getByRole('tab', { name: /Workflows/ });
        if (await t2.count()) {
          await t2.first().click();
          await shot(page, '89-studio-brouillon-workflows', { hideToasts: true });
        }
      }
    }
  });

  await step('transition refusée décision', async () => {
    await page.locator('.sidebar .nav-sub', { hasText: 'Déploiement' }).first().click();
    await page.getByRole('tab', { name: 'Décisions', exact: true }).click();
    await page.getByRole('button', { name: '+ Décision' }).click();
    await dialog.getByLabel('Titre').fill('Choisir l’hébergement du serveur d’appels');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Choisir l’hébergement du serveur d’appels' }).click();
    await dialog.waitFor();
    await shot(page, '97-fiche-decision-transition-bloquee', { hideToasts: true });
    const txt = await dialog.innerText();
    log('texte fiche décision', txt.slice(0, 1200));
    await dialog.getByRole('button', { name: 'Annuler' }).click();
  });

  await step('statut réunion', async () => {
    await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await page.getByRole('button', { name: 'Fiche et statut' }).click();
    await page.waitForTimeout(400);
    await shot(page, '98-reunion-fiche-et-statut', { hideToasts: true });
    if (await dialog.isVisible()) {
      log('statuts réunion', (await dialog.innerText()).slice(0, 600));
      await dialog.getByRole('button', { name: 'Annuler' }).click();
    }
  });

  await step('registre des réunions vs réunions', async () => {
    await page.getByRole('tab', { name: 'Registre des réunions', exact: true }).click();
    await shot(page, '99-registre-des-reunions-avec-r1', { hideToasts: true });
  });

  await step('focus onglets clavier', async () => {
    await page.getByRole('tab', { name: 'Actions', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(200);
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
    log('focus après flèche droite sur onglet Actions :', focused);
    await page.getByRole('tab', { name: 'Actions', exact: true }).focus();
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);
    log('focus après Tab depuis onglet Actions :', await page.evaluate(() => document.activeElement && document.activeElement.textContent));
    await shot(page, '59-focus-clavier-onglets', { hideToasts: true });
  });

  await step('action en retard dans les vues', async () => {
    await page.getByRole('tab', { name: 'Actions', exact: true }).click();
    const row = page.locator('.view-list tr[data-item-ref="A-1"]');
    const cls = await row.evaluate((el) => el.outerHTML.slice(0, 600));
    log('ligne A-1 (retard) html', cls);
  });

  await app.close();
})().catch((e) => {
  log('FATAL', String(e));
  process.exit(1);
});
